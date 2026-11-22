import { apiClient } from '@/lib/api'
import { compactParams } from '@/lib/params'
import type { ListQuery, Paginated, Product, ProductCategory, ProductPost, ProductStatus } from '@/types/api'

export interface ProductQuery extends ListQuery {
  status?: ProductStatus
  category?: ProductCategory
}

export type ProductPayload = {
  name: string
  brand?: string
  category: ProductCategory
  description?: string
  price?: number | null
  currency?: string
  productUrl?: string
  affiliateUrl?: string
  imageUrl?: string
  status?: ProductStatus
  notes?: string
}

export async function listProducts(query: ProductQuery) {
  const { data } = await apiClient.get<Paginated<Product>>('/products', { params: compactParams(query) })
  return data
}

export async function createProduct(payload: ProductPayload) {
  const { data } = await apiClient.post<Product>('/products', payload)
  return data
}

export async function updateProduct(id: string, payload: Partial<ProductPayload>) {
  const { data } = await apiClient.patch<Product>(`/products/${id}`, payload)
  return data
}

export async function deleteProduct(id: string) {
  const { data } = await apiClient.delete<{ ok: boolean }>(`/products/${id}`)
  return data
}

export async function listProductPosts(query: ListQuery & { productId?: string; contentPostId?: string }) {
  const { data } = await apiClient.get<Paginated<ProductPost>>('/product-posts', { params: compactParams(query) })
  return data
}

export async function createProductPost(payload: { productId: string; contentPostId: string }) {
  const { data } = await apiClient.post<ProductPost>('/product-posts', payload)
  return data
}

export async function deleteProductPost(id: string) {
  const { data } = await apiClient.delete<{ ok: boolean }>(`/product-posts/${id}`)
  return data
}
