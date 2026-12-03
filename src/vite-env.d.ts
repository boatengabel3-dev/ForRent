/// <reference types="vite/client" />

declare module '@paystack/inline-js' {
  export interface PaystackTransactionResponse {
    id?: number | string
    reference: string
    message?: string
    status?: string
    trans?: string
    transaction?: string
  }

  export interface PaystackCallbacks {
    onSuccess?: (transaction: PaystackTransactionResponse) => void
    onCancel?: () => void
    onError?: (error: { message?: string }) => void
    onLoad?: (data: { id?: number; accessCode?: string }) => void
  }

  export default class PaystackPop {
    resumeTransaction(accessCode: string, callbacks?: PaystackCallbacks): unknown
    newTransaction(options: Record<string, unknown> & PaystackCallbacks): unknown
    cancelTransaction?(id?: string): void
  }
}
