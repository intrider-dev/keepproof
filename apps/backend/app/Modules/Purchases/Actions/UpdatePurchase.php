<?php

declare(strict_types=1);

namespace App\Modules\Purchases\Actions;

use App\Modules\Accounts\Models\User;
use App\Modules\Purchases\Data\PurchaseData;
use App\Modules\Purchases\Enums\PurchaseState;
use App\Modules\Purchases\Models\Purchase;
use App\Modules\Shared\Audit\AuditRecorder;
use Illuminate\Support\Facades\DB;

final readonly class UpdatePurchase
{
    public function __construct(
        private CreatePurchase $createPurchase,
        private CalculatePurchaseDeadlines $calculateDeadlines,
        private AuditRecorder $audit,
    ) {}

    /**
     * @param  PurchaseState|null  $state  Target state, applied before deadlines are recalculated so that
     *                                     draft previews stay inactive and activation schedules reminders.
     */
    public function execute(User $actor, Purchase $purchase, PurchaseData $data, ?PurchaseState $state = null): Purchase
    {
        return DB::transaction(function () use ($actor, $purchase, $data, $state): Purchase {
            $attributes = $this->createPurchase->attributes($data, $data->timezone ?? $purchase->timezone);
            if ($state !== null && $state !== $purchase->state) {
                $attributes['state'] = $state;
                if ($state === PurchaseState::Active) {
                    $attributes['activated_at'] = now();
                }
            }
            $purchase->update($attributes);
            $purchase->items()->delete();

            foreach ($data->items as $item) {
                $purchase->items()->create($item->toArray());
            }

            $this->calculateDeadlines->execute($purchase->refresh());
            $this->audit->record('purchase.updated', $actor, $purchase->household, $purchase, [
                'deadlines_recalculated' => true,
            ]);

            return $purchase->refresh()->load(['items', 'deadlines']);
        });
    }
}
