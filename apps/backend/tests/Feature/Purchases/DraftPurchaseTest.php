<?php

declare(strict_types=1);

namespace Tests\Feature\Purchases;

use App\Modules\Accounts\Models\User;
use App\Modules\Households\Enums\HouseholdRole;
use App\Modules\Households\Models\Household;
use App\Modules\Households\Models\HouseholdMember;
use App\Modules\Purchases\Models\Purchase;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class DraftPurchaseTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-07-20 12:00:00 UTC');
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function test_a_draft_previews_deadlines_but_schedules_nothing_until_it_is_saved(): void
    {
        [$owner, $household] = $this->householdWithOwner();

        $created = $this->actingAs($owner)
            ->postJson('/api/v1/households/'.$household->id.'/purchases', [...$this->payload(), 'save_as_draft' => true])
            ->assertCreated()
            ->assertJsonPath('data.state', 'draft')
            ->assertJsonPath('data.activated_at', null)
            ->assertJsonPath('data.deadlines.0.active', false)
            ->assertJsonPath('data.deadlines.1.active', false)
            ->assertJsonFragment(['kind' => 'return', 'due_on' => '2026-08-07']);
        $purchaseId = $created->json('data.id');
        self::assertIsString($purchaseId);
        $this->assertDatabaseCount('reminders', 0);

        $this->actingAs($owner)
            ->putJson('/api/v1/households/'.$household->id.'/purchases/'.$purchaseId, $this->payload())
            ->assertOk()
            ->assertJsonPath('data.state', 'active')
            ->assertJsonPath('data.deadlines.0.active', true)
            ->assertJsonPath('data.deadlines.1.active', true);

        self::assertNotNull(Purchase::query()->findOrFail($purchaseId)->activated_at);
        self::assertGreaterThan(0, DB::table('reminders')->count());
    }

    public function test_a_draft_can_be_saved_again_without_activating_it(): void
    {
        [$owner, $household] = $this->householdWithOwner();
        $purchaseId = $this->actingAs($owner)
            ->postJson('/api/v1/households/'.$household->id.'/purchases', [...$this->payload(), 'save_as_draft' => true])
            ->assertCreated()
            ->json('data.id');
        self::assertIsString($purchaseId);

        $this->actingAs($owner)
            ->putJson('/api/v1/households/'.$household->id.'/purchases/'.$purchaseId, [
                ...$this->payload(),
                'merchant' => 'Northstar Home Outlet',
                'save_as_draft' => true,
            ])
            ->assertOk()
            ->assertJsonPath('data.state', 'draft')
            ->assertJsonPath('data.merchant', 'Northstar Home Outlet')
            ->assertJsonPath('data.deadlines.0.active', false);

        $this->assertDatabaseCount('reminders', 0);
    }

    public function test_an_active_purchase_cannot_be_turned_back_into_a_draft(): void
    {
        [$owner, $household] = $this->householdWithOwner();
        $purchaseId = $this->actingAs($owner)
            ->postJson('/api/v1/households/'.$household->id.'/purchases', $this->payload())
            ->assertCreated()
            ->json('data.id');
        self::assertIsString($purchaseId);
        $reminders = DB::table('reminders')->count();

        $this->actingAs($owner)
            ->putJson('/api/v1/households/'.$household->id.'/purchases/'.$purchaseId, [
                ...$this->payload(),
                'save_as_draft' => true,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['save_as_draft']);

        $this->assertDatabaseHas('purchases', ['id' => $purchaseId, 'state' => 'active']);
        $this->assertSame($reminders, DB::table('reminders')->count());
    }

    /** @return array<string, mixed> */
    private function payload(): array
    {
        return [
            'merchant' => 'Northstar Home',
            'purchase_date' => '2026-07-08',
            'timezone' => 'America/New_York',
            'receipt_number' => 'NS-1042',
            'currency' => 'USD',
            'total_minor' => 13950,
            'country_region' => 'US',
            'return_period_quantity' => 30,
            'return_period_unit' => 'days',
            'return_counting_convention' => 'purchase_day_exclusive',
            'warranty_period_quantity' => 24,
            'warranty_period_unit' => 'months',
            'warranty_counting_convention' => 'purchase_day_exclusive',
            'items' => [[
                'name' => 'Linen floor lamp, oak',
                'quantity' => 1,
                'unit_price_minor' => 12900,
                'serial_number' => null,
            ]],
        ];
    }

    /** @return array{User, Household} */
    private function householdWithOwner(): array
    {
        $owner = User::factory()->create(['name' => 'Morgan', 'timezone' => 'America/New_York']);
        $household = Household::factory()->create([
            'name' => 'Morgan household',
            'owner_user_id' => $owner->id,
            'is_personal' => true,
        ]);
        HouseholdMember::query()->create([
            'household_id' => $household->id,
            'user_id' => $owner->id,
            'role' => HouseholdRole::Owner,
            'joined_at' => now(),
        ]);

        return [$owner, $household];
    }
}
