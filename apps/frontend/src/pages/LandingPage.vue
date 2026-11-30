<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import DeadlineTicket from '../components/DeadlineTicket.vue'
import KpBadge from '../components/KpBadge.vue'
import KpLogo from '../components/KpLogo.vue'
import { deadlineEntries, openEntries } from '../lib/deadlines'
import { formatLongDate } from '../lib/format'
import { purchaseFixtures } from '../demo/fixtures'

const route = useRoute()
const deleted = computed(() => route.query.deleted === '1')
const sample = computed(() => openEntries(deadlineEntries(purchaseFixtures))[0])

const questions = [
  {
    q: 'What if the receipt doesn’t say how long returns are?',
    a: 'Add the period yourself, from the store’s site or the box. We count it the way most stores do: from the day after purchase. You can switch to counting the purchase day too.',
  },
  {
    q: 'Does it work with online orders?',
    a: 'Yes. Upload the order confirmation as a PDF or a screenshot, or enter the order by hand. Store, date and total are enough to start.',
  },
  {
    q: 'Can my partner see our purchases?',
    a: 'Yes. Invite them to your household. Everyone in it sees the same purchases, and each person picks their own reminders.',
  },
  {
    q: 'What does it cost?',
    a: 'KeepProof is open source and free to run yourself. There is no paid plan and no advertising.',
  },
]
</script>

<template>
  <div class="landing">
    <header class="landing__header l-container">
      <RouterLink class="c-logo" to="/" aria-label="KeepProof home"><KpLogo /></RouterLink>
      <nav class="landing__links" aria-label="Sections">
        <a class="c-button c-button--ghost c-button--sm" href="#how-it-works">How it works</a>
        <a class="c-button c-button--ghost c-button--sm" href="#privacy">Privacy</a>
        <a class="c-button c-button--ghost c-button--sm" href="#questions">Questions</a>
      </nav>
      <div class="landing__actions">
        <RouterLink class="c-button c-button--ghost" to="/login">Sign in</RouterLink>
        <RouterLink class="c-button c-button--primary" to="/register">Start free</RouterLink>
      </div>
    </header>

    <main id="main-content" tabindex="-1">
      <p v-if="deleted" class="c-banner l-container landing__notice" role="status">
        <AppIcon name="circle-check" />
        <span>Your account and its data were deleted.</span>
      </p>

      <section class="landing__hero l-container" aria-labelledby="hero-title">
        <div class="landing__hero-copy">
          <h1 id="hero-title" class="landing__headline">Know the last day you can return it</h1>
          <p class="t-body-lg t-secondary">
            Upload a receipt. KeepProof reads the store, the date and the return terms, works out
            both deadlines and reminds you before they close.
          </p>
          <div class="landing__cta">
            <RouterLink class="c-button c-button--primary" to="/register">Start free</RouterLink>
            <RouterLink class="c-button c-button--secondary" to="/demo">Try the demo</RouterLink>
          </div>
          <p class="t-body-sm t-secondary">Free for your household. Receipts stay private.</p>
        </div>
        <div v-if="sample" class="landing__product sample-ticket" inert aria-hidden="true">
          <DeadlineTicket :entry="sample" />
        </div>
      </section>

      <section id="how-it-works" class="landing__section l-container" aria-labelledby="how-title">
        <h2 id="how-title" class="landing__section-title">
          From paper slip to reminder in a minute
        </h2>

        <div class="landing__step">
          <div class="landing__step-copy">
            <h3 class="t-heading-xl">Upload or photograph the receipt</h3>
            <p class="t-body-lg t-secondary">
              JPG, PNG or PDF. Long till slips, order confirmations and crumpled paper all work.
            </p>
          </div>
          <div class="landing__visual c-file-drop" aria-hidden="true">
            <div class="c-file-drop__file">
              <AppIcon name="file-text" :size="24" />
              <div class="c-file-drop__text">
                <p class="t-body-md-strong">northstar-receipt.pdf</p>
                <p class="c-file-drop__hint">Uploading… 1.4 of 2.2 MB</p>
              </div>
            </div>
            <div class="c-progress"><div class="c-progress__value landing__progress"></div></div>
          </div>
        </div>

        <div class="landing__step">
          <div class="landing__step-copy">
            <h3 class="t-heading-xl">Check what we read</h3>
            <p class="t-body-lg t-secondary">
              Anything we weren’t sure about is marked, with the part of the receipt it came from.
              You confirm it once.
            </p>
          </div>
          <div class="landing__visual landing__fields" aria-hidden="true">
            <div class="c-field c-review-field c-review-field--check">
              <div class="c-field__label">
                <span>Total paid</span><KpBadge tone="attention">Check</KpBadge>
              </div>
              <div class="c-input c-review-field__input landing__fake-input">$139.50</div>
              <p class="c-field__helper">
                Faint print on the total line. Compare with the paper receipt.
              </p>
            </div>
            <div class="c-field c-review-field c-review-field--read">
              <div class="c-field__label"><span>Return window</span></div>
              <div class="c-input c-review-field__input landing__fake-input">30 days</div>
              <p class="c-field__helper">Read from the returns line · 96% sure</p>
            </div>
          </div>
        </div>

        <div class="landing__step">
          <div class="landing__step-copy">
            <h3 class="t-heading-xl">Get reminded before it closes</h3>
            <p class="t-body-lg t-secondary">
              7, 3 and 1 day before a return window closes, and a month before a warranty ends. By
              email and in the app.
            </p>
          </div>
          <div class="landing__visual landing__email" aria-hidden="true">
            <p class="t-caption-md t-secondary">From KeepProof, 09:00 in your time zone</p>
            <p class="t-heading-lg">Return window deadline is approaching</p>
            <p class="t-body-md">
              Return window for {{ sample?.purchase.merchant ?? 'Northstar Home' }} is due on
              {{ sample ? formatLongDate(sample.deadline.dueOn) : 'Friday, 7 August' }}.
            </p>
            <span class="c-button c-button--secondary">Review purchase</span>
          </div>
        </div>
      </section>

      <section id="privacy" class="landing__privacy" aria-labelledby="privacy-title">
        <div class="l-container landing__privacy-row">
          <h2 id="privacy-title" class="landing__section-title">Private by default</h2>
          <ul class="landing__facts">
            <li>
              <AppIcon name="shield-check" />
              Receipts are read on our servers. Sending a hard-to-read one to an external AI service
              is off until you allow it for that upload.
            </li>
            <li>
              <AppIcon name="shield-check" />
              Your household sees your purchases. Nobody else does: no ads, no selling data, no
              training on your receipts.
            </li>
            <li>
              <AppIcon name="shield-check" />
              Download everything or delete your account from Privacy, whenever you like.
            </li>
          </ul>
        </div>
      </section>

      <section
        id="questions"
        class="landing__section l-container landing__questions"
        aria-labelledby="questions-title"
      >
        <h2 id="questions-title" class="landing__section-title">Questions</h2>
        <div class="landing__faq">
          <details v-for="(item, index) in questions" :key="item.q" class="faq" :open="index === 0">
            <summary class="faq__question">
              <span class="t-heading-lg">{{ item.q }}</span>
              <AppIcon class="faq__icon" name="chevron-down" :size="24" />
            </summary>
            <p class="t-body-lg t-secondary faq__answer">{{ item.a }}</p>
          </details>
        </div>
      </section>
    </main>

    <footer class="landing__footer l-container">
      <div class="landing__footer-cta">
        <p class="t-heading-xl">Add your first receipt now and see the deadline it was hiding.</p>
        <RouterLink class="c-button c-button--primary" to="/register">Start free</RouterLink>
      </div>
      <div class="landing__legal">
        <KpLogo type="mark" />
        <p class="t-body-md t-secondary">
          © 2026 KeepProof. Not legal advice; check the store’s terms.
        </p>
        <a
          class="text-link t-body-md"
          href="https://github.com/intrider-dev/keepproof"
          rel="noopener"
          >Source code</a
        >
        <RouterLink class="text-link t-body-md" to="/docs/api">API</RouterLink>
      </div>
    </footer>
  </div>
</template>
