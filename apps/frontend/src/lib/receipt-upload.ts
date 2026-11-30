import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { ApiProblem } from './api'
import { appStore } from '../stores/app'

/** Shared upload flow for the overview empty state and the Add purchase page. */
export const useReceiptUpload = () => {
  const router = useRouter()
  const busy = ref(false)
  const fileName = ref('')
  const error = ref<{ title: string; detail: string } | undefined>()

  const upload = async (file: File, externalAiConsent = false): Promise<void> => {
    if (busy.value) return
    busy.value = true
    fileName.value = file.name
    error.value = undefined
    try {
      const documentId = await appStore.uploadReceipt(file, externalAiConsent)
      await router.push(`/app/review/${documentId}`)
    } catch (reason) {
      error.value = {
        title: 'We couldn’t read this receipt',
        detail:
          reason instanceof ApiProblem
            ? reason.problem.detail
            : reason instanceof Error
              ? reason.message
              : 'Try a sharper photo or enter the purchase by hand.',
      }
    } finally {
      busy.value = false
    }
  }

  const reject = (title: string, detail: string): void => {
    error.value = { title, detail }
  }

  return { busy, fileName, error, upload, reject }
}
