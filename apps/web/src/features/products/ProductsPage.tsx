import { Button } from '@/components/ui/Button'
import { Card, CardFooter, CardToolbar } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { FieldError, Input, Label, Select, Textarea } from '@/components/ui/Field'
import { FilterBar, FilterSelect } from '@/components/ui/FilterBar'
import { FormDialog } from '@/components/ui/FormDialog'
import { LoadingState } from '@/components/ui/LoadingState'
import { Modal } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { Pagination } from '@/components/ui/Pagination'
import { SearchInput } from '@/components/ui/SearchInput'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { useToast } from '@/components/ui/Toast'
import { usePosts } from '@/features/calendar/hooks'
import { formatVnd } from '@/lib/format'
import { PRODUCT_CATEGORY_LABEL, PRODUCT_STATUS_LABEL } from '@/lib/labels'
import {
  PRODUCT_CATEGORIES,
  PRODUCT_STATUSES,
  type Product,
  type ProductCategory,
  type ProductStatus,
} from '@/types/api'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link2, Package, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useProductMutations, useProductPosts, useProducts } from './hooks'
import { productFormSchema, type ProductFormValues } from './schema'

export function ProductsPage() {
  const toast = useToast()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState('updatedAt')
  const [order, setOrder] = useState<'asc' | 'desc'>('desc')
  const [editing, setEditing] = useState<Product | null | 'new'>(null)
  const [pendingDelete, setPendingDelete] = useState<Product | null>(null)
  const [linking, setLinking] = useState<Product | null>(null)
  const [postId, setPostId] = useState('')

  const query = {
    page,
    limit: 10,
    search,
    sort,
    order,
    category: (category || undefined) as ProductCategory | undefined,
    status: (status || undefined) as ProductStatus | undefined,
  }
  const { data, isLoading, isError, error, refetch } = useProducts(query)
  const mutations = useProductMutations()
  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: emptyProduct(),
  })

  const openCreate = () => {
    form.reset(emptyProduct())
    setEditing('new')
  }

  const openEdit = (product: Product) => {
    form.reset({
      name: product.name,
      brand: product.brand,
      category: product.category,
      description: product.description,
      price: product.price == null ? '' : String(product.price),
      currency: product.currency,
      productUrl: product.productUrl,
      affiliateUrl: product.affiliateUrl,
      imageUrl: product.imageUrl,
      status: product.status,
      notes: product.notes,
    })
    setEditing(product)
  }

  const toPayload = (values: ProductFormValues) => ({
    name: values.name,
    brand: values.brand,
    category: values.category,
    description: values.description,
    price: values.price ? Number(values.price) : null,
    currency: values.currency || 'VND',
    productUrl: values.productUrl,
    affiliateUrl: values.affiliateUrl,
    imageUrl: values.imageUrl,
    status: values.status,
    notes: values.notes,
  })

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (editing === 'new') {
        await mutations.create.mutateAsync(toPayload(values))
        toast.success('Đã tạo sản phẩm')
      } else if (editing) {
        await mutations.update.mutateAsync({ id: editing.id, payload: toPayload(values) })
        toast.success('Đã cập nhật sản phẩm')
      }
      setEditing(null)
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không lưu được sản phẩm')
    }
  })

  if (isLoading) return <LoadingState />
  if (isError) {
    return <ErrorState message={error instanceof Error ? error.message : 'Không tải được sản phẩm'} onRetry={() => void refetch()} />
  }

  const rows = data?.data ?? []

  return (
    <div className="space-y-4">
      <PageHeader
        title="Sản phẩm"
        description="Quản lý sản phẩm và gắn với bài đăng."
        actions={
          <Button variant="soft" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
            Thêm sản phẩm
          </Button>
        }
      />
      <Card>
        <CardToolbar>
      <FilterBar>
        <SearchInput
          value={search}
          onChange={(value) => {
            setSearch(value)
            setPage(1)
          }}
              placeholder="Tìm kiếm sản phẩm..."
        />
        <FilterSelect
          label="Danh mục"
          value={category}
          onChange={(event) => {
            setCategory(event.target.value)
            setPage(1)
          }}
        >
          <option value="">Tất cả</option>
          {PRODUCT_CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {PRODUCT_CATEGORY_LABEL[item]}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect
          label="Trạng thái"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value)
            setPage(1)
          }}
        >
          <option value="">Tất cả</option>
          {PRODUCT_STATUSES.map((item) => (
            <option key={item} value={item}>
              {PRODUCT_STATUS_LABEL[item]}
            </option>
          ))}
        </FilterSelect>
      </FilterBar>
        </CardToolbar>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Package className="h-5 w-5" />}
          title="Chưa có sản phẩm"
          description="Thêm sản phẩm để gắn vào bài đăng."
          action={
            <Button variant="soft" onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
              Thêm sản phẩm
            </Button>
          }
        />
      ) : (
        <DataTable
          rows={rows}
          sort={sort}
          order={order}
          onSort={(key) => {
            if (sort === key) setOrder((current) => (current === 'asc' ? 'desc' : 'asc'))
            else {
              setSort(key)
              setOrder('asc')
            }
            setPage(1)
          }}
          columns={[
            {
              key: 'name',
              header: 'Tên sản phẩm',
              sortable: true,
              render: (row) => (
                <span className="inline-flex items-center gap-3">
                  {row.imageUrl ? (
                    <img src={row.imageUrl} alt="" className="size-10 rounded-lg object-cover bg-[#F7F8FC]" />
                  ) : (
                    <span className="flex size-10 items-center justify-center rounded-lg bg-[#F7F8FC] text-muted">
                      <Package className="h-4 w-4" />
                    </span>
                  )}
                  <span>
                    <span className="block font-medium text-ink">{row.name}</span>
                    {row.brand ? <span className="block text-xs text-muted">{row.brand}</span> : null}
                  </span>
                </span>
              ),
            },
            {
              key: 'category',
              header: 'Danh mục',
              render: (row) => (
                <span className="inline-flex rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700 ring-1 ring-indigo-100">
                  {PRODUCT_CATEGORY_LABEL[row.category]}
                </span>
              ),
            },
            {
              key: 'price',
              header: 'Giá',
              sortable: true,
              render: (row) => (row.price == null ? '—' : formatVnd(row.price)),
            },
            {
              key: 'posts',
              header: 'Bài đăng liên kết',
              render: (row) => (
                <span className="text-sm font-medium text-indigo-700">{row.posts?.length ?? 0} bài</span>
              ),
            },
            {
              key: 'status',
              header: 'Trạng thái',
              sortable: true,
              render: (row) => <StatusBadge value={row.status} label={PRODUCT_STATUS_LABEL[row.status]} />,
            },
            {
              key: 'actions',
              header: '',
              render: (row) => (
                <div className="flex justify-end gap-1">
                  <Button variant="ghost" size="sm" onClick={() => setLinking(row)} icon={<Link2 className="h-4 w-4" />}>
                    Liên kết
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => openEdit(row)} icon={<Pencil className="h-4 w-4" />}>
                    Sửa
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setPendingDelete(row)} icon={<Trash2 className="h-4 w-4" />}>
                    Xóa
                  </Button>
                </div>
              ),
            },
          ]}
        />
      )}

        <CardFooter>
          <Pagination
            page={data?.pagination.page ?? 1}
            totalPages={data?.pagination.totalPages ?? 1}
            total={data?.pagination.total ?? 0}
            limit={10}
            onPage={setPage}
          />
        </CardFooter>
      </Card>

      <FormDialog
        open={editing !== null}
        title={editing === 'new' ? 'Thêm sản phẩm' : 'Sửa sản phẩm'}
        onClose={() => setEditing(null)}
        onSubmit={onSubmit}
        submitting={mutations.create.isPending || mutations.update.isPending}
        wide
      >
        <div>
          <Label htmlFor="product-name">Tên</Label>
          <Input id="product-name" {...form.register('name')} />
          <FieldError message={form.formState.errors.name?.message} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="product-brand">Thương hiệu</Label>
            <Input id="product-brand" {...form.register('brand')} />
          </div>
          <div>
            <Label htmlFor="product-category">Danh mục</Label>
            <Select id="product-category" {...form.register('category')}>
              {PRODUCT_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {PRODUCT_CATEGORY_LABEL[item]}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="product-price">Giá</Label>
            <Input id="product-price" type="number" min={0} {...form.register('price')} />
          </div>
          <div>
            <Label htmlFor="product-currency">Tiền tệ</Label>
            <Input id="product-currency" {...form.register('currency')} />
          </div>
          <div>
            <Label htmlFor="product-status">Trạng thái</Label>
            <Select id="product-status" {...form.register('status')}>
              {PRODUCT_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {PRODUCT_STATUS_LABEL[item]}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="product-url">URL sản phẩm</Label>
            <Input id="product-url" {...form.register('productUrl')} />
          </div>
          <div>
            <Label htmlFor="product-aff">Affiliate URL</Label>
            <Input id="product-aff" {...form.register('affiliateUrl')} />
          </div>
          <div>
            <Label htmlFor="product-image">Ảnh</Label>
            <Input id="product-image" {...form.register('imageUrl')} />
          </div>
        </div>
        <div>
          <Label htmlFor="product-desc">Mô tả</Label>
          <Textarea id="product-desc" {...form.register('description')} />
        </div>
        <div>
          <Label htmlFor="product-notes">Ghi chú</Label>
          <Textarea id="product-notes" {...form.register('notes')} />
        </div>
      </FormDialog>

      <ProductLinkDialog
        product={linking}
        onClose={() => setLinking(null)}
        postId={postId}
        setPostId={setPostId}
        onLink={async () => {
          if (!linking || !postId) return
          try {
            await mutations.link.mutateAsync({ productId: linking.id, contentPostId: postId })
            toast.success('Đã liên kết bài đăng')
            setPostId('')
          } catch (caught) {
            toast.error(caught instanceof Error ? caught.message : 'Không liên kết được')
          }
        }}
        onUnlink={async (id) => {
          try {
            await mutations.unlink.mutateAsync(id)
            toast.success('Đã gỡ liên kết')
          } catch (caught) {
            toast.error(caught instanceof Error ? caught.message : 'Không gỡ được')
          }
        }}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Xóa sản phẩm"
        message={`Xóa “${pendingDelete?.name ?? ''}”?`}
        confirmLabel="Xóa"
        danger
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return
          void mutations.remove
            .mutateAsync(pendingDelete.id)
            .then(() => toast.success('Đã xóa sản phẩm'))
            .catch((caught: unknown) => toast.error(caught instanceof Error ? caught.message : 'Không xóa được'))
        }}
      />
    </div>
  )
}

function ProductLinkDialog({
  product,
  onClose,
  postId,
  setPostId,
  onLink,
  onUnlink,
}: {
  product: Product | null
  onClose: () => void
  postId: string
  setPostId: (value: string) => void
  onLink: () => Promise<void>
  onUnlink: (id: string) => Promise<void>
}) {
  const links = useProductPosts(product?.id ?? null)
  const posts = usePosts({ page: 1, limit: 100, sort: 'updatedAt', order: 'desc' })

  return (
    <Modal open={product !== null} title={`Liên kết · ${product?.name ?? ''}`} onClose={onClose} wide>
      <div className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Select value={postId} onChange={(event) => setPostId(event.target.value)}>
            <option value="">Chọn bài đăng</option>
            {(posts.data?.data ?? []).map((post) => (
              <option key={post.id} value={post.id}>
                {post.title}
              </option>
            ))}
          </Select>
          <Button onClick={() => void onLink()} disabled={!postId}>
            Gắn bài
          </Button>
        </div>
        {(links.data?.data ?? []).length === 0 ? (
          <p className="text-sm text-slate-500">Chưa liên kết bài đăng nào.</p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {(links.data?.data ?? []).map((link) => (
              <li key={link.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span>{link.contentPost?.title ?? link.contentPostId}</span>
                <Button variant="ghost" size="sm" onClick={() => void onUnlink(link.id)}>
                  Gỡ
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  )
}

function emptyProduct(): ProductFormValues {
  return {
    name: '',
    brand: '',
    category: 'OTHER',
    description: '',
    price: '',
    currency: 'VND',
    productUrl: '',
    affiliateUrl: '',
    imageUrl: '',
    status: 'RESEARCHING',
    notes: '',
  }
}
