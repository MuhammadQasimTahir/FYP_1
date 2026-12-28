import {
  apiRequest,
  type BatchDetail,
  batchDetailSchema,
  batchListSchema,
  type BatchSummary,
  batchSummarySchema,
  type ImportMethod,
  type ImportPreview,
  importPreviewSchema,
} from '@/lib/api'

export interface ImportInput {
  method: ImportMethod
  content: string
}

export function postPreview(input: ImportInput): Promise<ImportPreview> {
  return apiRequest('/api/v1/import/preview', { method: 'POST', body: input, schema: importPreviewSchema })
}

export function postImport(input: ImportInput): Promise<BatchSummary> {
  return apiRequest('/api/v1/import', { method: 'POST', body: input, schema: batchSummarySchema })
}

export function getBatches(signal?: AbortSignal): Promise<BatchSummary[]> {
  return apiRequest('/api/v1/batches', { signal, schema: batchListSchema })
}

export function getBatch(id: string, signal?: AbortSignal): Promise<BatchDetail> {
  return apiRequest(`/api/v1/batches/${encodeURIComponent(id)}`, { signal, schema: batchDetailSchema })
}

export function continueBatch(id: string): Promise<BatchSummary> {
  return apiRequest(`/api/v1/batches/${encodeURIComponent(id)}/enrich`, {
    method: 'POST',
    schema: batchSummarySchema,
  })
}
