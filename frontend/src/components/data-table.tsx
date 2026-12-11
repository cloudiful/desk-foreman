import {
  tableFeatures,
  useTable,
  type ColumnDef,
  type RowData,
} from '@tanstack/react-table'
import { DataTableView, type DataTableRowWrapper } from '@cloudiful/ui/table'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { useTheme } from '@/lib/theme-context'

const dataTableFeatures = tableFeatures({})
export type DataTableColumn<TData extends RowData> = ColumnDef<
  typeof dataTableFeatures,
  TData
>

interface DataTableProps<TData extends RowData> {
  columns: DataTableColumn<TData>[]
  data: TData[]
  getRowId: (row: TData, index: number) => string
  loading?: boolean
  emptyTitle?: string
  emptyDescription?: string
  caption?: string
  wrapRow?: (
    row: TData,
    element: Parameters<
      DataTableRowWrapper<typeof dataTableFeatures, TData>
    >[1],
  ) => ReturnType<DataTableRowWrapper<typeof dataTableFeatures, TData>>
}

export function DataTable<TData extends RowData>({
  columns,
  data,
  getRowId,
  loading = false,
  emptyTitle,
  emptyDescription,
  caption,
  wrapRow,
}: DataTableProps<TData>) {
  const { t } = useTranslation()
  const { mode } = useTheme()
  const table = useTable({
    features: dataTableFeatures,
    data,
    columns,
    getRowId: (row, index) => getRowId(row, index),
  })

  return (
    <DataTableView
      table={table}
      label={caption ?? emptyTitle ?? t('shared.empty.noData')}
      theme={mode}
      wrapRow={
        wrapRow ? (row, element) => wrapRow(row.original, element) : undefined
      }
      busy={loading}
      headerProps={() => ({ className: 'whitespace-nowrap' })}
      cellProps={() => ({ className: 'whitespace-nowrap' })}
      emptyContent={
        loading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="flex gap-4">
                {columns.map((_, cellIndex) => (
                  <Skeleton key={cellIndex} className="h-4 w-full" />
                ))}
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title={emptyTitle ?? t('shared.empty.noData')}
            description={emptyDescription}
          />
        )
      }
    />
  )
}
