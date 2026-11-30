<script setup lang="ts">
import { onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import SwaggerUIBundle from 'swagger-ui-dist/swagger-ui-es-bundle.js'
import 'swagger-ui-dist/swagger-ui.css'
import '../styles/api-docs.css'
import KpLogo from '../components/KpLogo.vue'

onMounted(() => {
  SwaggerUIBundle({
    dom_id: '#swagger-ui',
    url: '/docs/openapi.yaml',
    deepLinking: true,
    displayRequestDuration: true,
    persistAuthorization: false,
    presets: [SwaggerUIBundle.presets.apis],
    requestInterceptor: (request) => {
      request.credentials = 'include'
      return request
    },
  })
})
</script>

<template>
  <div class="api-docs">
    <header class="api-docs__header l-container">
      <RouterLink class="c-logo" to="/" aria-label="KeepProof home"><KpLogo /></RouterLink>
      <a class="c-button c-button--secondary c-button--sm" href="/docs/openapi.yaml">Open YAML</a>
    </header>
    <main id="main-content" class="l-container api-docs__main" tabindex="-1">
      <div class="l-page-header">
        <div class="l-page-header__text">
          <h1 class="l-page-header__title">API documentation</h1>
          <p class="l-page-header__summary">
            Versioned REST contract, generated from the same OpenAPI file the web app is typed
            against.
          </p>
        </div>
      </div>
      <p class="c-banner">
        Try-it-out requests stay on this origin and use your current session. Unsafe calls need the
        CSRF cookie first. Never paste production credentials into local documentation.
      </p>
      <div id="swagger-ui" aria-label="KeepProof OpenAPI operations"></div>
    </main>
  </div>
</template>
