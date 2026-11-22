import { queryKeys } from '@/lib/query-keys'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createProduct,
  createProductPost,
  deleteProduct,
  deleteProductPost,
  listProductPosts,
  listProducts,
  updateProduct,
  type ProductPayload,
  type ProductQuery,
} from './api'

export function useProducts(query: ProductQuery) {
  return useQuery({
    queryKey: queryKeys.products(query),
    queryFn: () => listProducts(query),
  })
}

export function useProductPosts(productId: string | null) {
  return useQuery({
    queryKey: queryKeys.productPosts({ productId: productId ?? undefined, limit: 100 }),
    queryFn: () => listProductPosts({ productId: productId ?? undefined, limit: 100 }),
    enabled: Boolean(productId),
  })
}

export function useProductMutations() {
  const client = useQueryClient()
  const invalidate = () => {
    void client.invalidateQueries({ queryKey: ['products'] })
    void client.invalidateQueries({ queryKey: ['product-posts'] })
    void client.invalidateQueries({ queryKey: queryKeys.dashboard })
  }
  return {
    create: useMutation({ mutationFn: createProduct, onSuccess: invalidate }),
    update: useMutation({
      mutationFn: ({ id, payload }: { id: string; payload: Partial<ProductPayload> }) => updateProduct(id, payload),
      onSuccess: invalidate,
    }),
    remove: useMutation({ mutationFn: deleteProduct, onSuccess: invalidate }),
    link: useMutation({ mutationFn: createProductPost, onSuccess: invalidate }),
    unlink: useMutation({ mutationFn: deleteProductPost, onSuccess: invalidate }),
  }
}
