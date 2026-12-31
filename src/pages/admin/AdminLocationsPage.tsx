import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  FolderTree,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { StatusBadge } from '@/components/status-badge/StatusBadge'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { DashboardSkeleton } from '@/components/feedback/PageSkeleton'
import {
  deleteCategory,
  deleteDepartment,
  fetchAllCategories,
  fetchAllDepartments,
  fetchAllShelves,
  toggleShelfActive,
  upsertCategory,
  upsertDepartment,
  upsertShelf,
} from '@/services/adminService'
import type { Category, Department, Shelf } from '@/types/database'

type LocationTab = 'shelves' | 'categories' | 'departments'

export function AdminLocationsPage() {
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState<LocationTab>('shelves')
  const [feedback, setFeedback] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  // Shelf modal state
  const [shelfOpen, setShelfOpen] = useState(false)
  const [editingShelf, setEditingShelf] = useState<Shelf | null>(null)
  const [siteName, setSiteName] = useState('Main Library')
  const [floorLabel, setFloorLabel] = useState('Floor 1')
  const [sectionCode, setSectionCode] = useState('')
  const [sectionName, setSectionName] = useState('')
  const [rackCode, setRackCode] = useState('')
  const [shelfCode, setShelfCode] = useState('')
  const [displayLabel, setDisplayLabel] = useState('')
  const [mapFloorId, setMapFloorId] = useState('floor-1')
  const [mapX, setMapX] = useState('')
  const [mapY, setMapY] = useState('')
  const [shelfActive, setShelfActive] = useState(true)

  // Category modal state
  const [catOpen, setCatOpen] = useState(false)
  const [editingCat, setEditingCat] = useState<Category | null>(null)
  const [catName, setCatName] = useState('')
  const [catDesc, setCatDesc] = useState('')

  // Department modal state
  const [deptOpen, setDeptOpen] = useState(false)
  const [editingDept, setEditingDept] = useState<Department | null>(null)
  const [deptName, setDeptName] = useState('')
  const [deptCode, setDeptCode] = useState('')

  const [saving, setSaving] = useState(false)

  const shelvesQuery = useQuery({
    queryKey: ['admin-shelves'],
    queryFn: fetchAllShelves,
  })

  const categoriesQuery = useQuery({
    queryKey: ['admin-categories'],
    queryFn: fetchAllCategories,
  })

  const departmentsQuery = useQuery({
    queryKey: ['admin-departments'],
    queryFn: fetchAllDepartments,
  })

  function openShelfModal(shelf?: Shelf) {
    setActionError(null)
    if (shelf) {
      setEditingShelf(shelf)
      setSiteName(shelf.site_name)
      setFloorLabel(shelf.floor_label)
      setSectionCode(shelf.section_code)
      setSectionName(shelf.section_name)
      setRackCode(shelf.rack_code)
      setShelfCode(shelf.shelf_code)
      setDisplayLabel(shelf.display_label)
      setMapFloorId(shelf.map_floor_id ?? '')
      setMapX(shelf.map_x !== null ? String(shelf.map_x) : '')
      setMapY(shelf.map_y !== null ? String(shelf.map_y) : '')
      setShelfActive(shelf.active)
    } else {
      setEditingShelf(null)
      setSiteName('Main Library')
      setFloorLabel('Floor 1')
      setSectionCode('')
      setSectionName('')
      setRackCode('')
      setShelfCode('S01')
      setDisplayLabel('')
      setMapFloorId('floor-1')
      setMapX('')
      setMapY('')
      setShelfActive(true)
    }
    setShelfOpen(true)
  }

  async function handleSaveShelf(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setActionError(null)
    setFeedback(null)

    try {
      const generatedLabel =
        displayLabel.trim() ||
        `${floorLabel.replace(/Floor\s*/i, 'F').trim()} · ${sectionCode.trim().toUpperCase()} · ${rackCode.trim().toUpperCase()} · ${shelfCode.trim().toUpperCase()}`

      await upsertShelf({
        id: editingShelf?.id,
        site_name: siteName,
        floor_label: floorLabel,
        section_code: sectionCode,
        section_name: sectionName,
        rack_code: rackCode,
        shelf_code: shelfCode,
        display_label: generatedLabel,
        map_floor_id: mapFloorId || null,
        map_x: mapX.trim() ? Number(mapX) : null,
        map_y: mapY.trim() ? Number(mapY) : null,
        active: shelfActive,
      })

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-shelves'] }),
        queryClient.invalidateQueries({ queryKey: ['locations-directory'] }),
        queryClient.invalidateQueries({ queryKey: ['shelves'] }),
      ])

      setFeedback(`Saved shelf "${generatedLabel}".`)
      setShelfOpen(false)
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to save shelf.'
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleToggleShelf(shelf: Shelf) {
    setActionError(null)
    setFeedback(null)
    try {
      await toggleShelfActive(shelf.id, !shelf.active)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-shelves'] }),
        queryClient.invalidateQueries({ queryKey: ['locations-directory'] }),
        queryClient.invalidateQueries({ queryKey: ['shelves'] }),
      ])
      setFeedback(
        `Marked shelf "${shelf.display_label}" as ${!shelf.active ? 'active' : 'inactive'}.`
      )
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to toggle shelf status.'
      )
    }
  }

  function openCategoryModal(cat?: Category) {
    setActionError(null)
    setEditingCat(cat ?? null)
    setCatName(cat?.name ?? '')
    setCatDesc(cat?.description ?? '')
    setCatOpen(true)
  }

  async function handleSaveCategory(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setActionError(null)
    setFeedback(null)

    try {
      await upsertCategory({
        id: editingCat?.id,
        name: catName,
        description: catDesc,
      })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-categories'] }),
        queryClient.invalidateQueries({ queryKey: ['categories'] }),
      ])
      setFeedback(`Saved category "${catName.trim()}".`)
      setCatOpen(false)
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to save category.'
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteCategory(cat: Category) {
    setActionError(null)
    setFeedback(null)
    try {
      await deleteCategory(cat.id)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-categories'] }),
        queryClient.invalidateQueries({ queryKey: ['categories'] }),
      ])
      setFeedback(`Deleted category "${cat.name}".`)
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to delete category.'
      )
    }
  }

  function openDeptModal(dept?: Department) {
    setActionError(null)
    setEditingDept(dept ?? null)
    setDeptName(dept?.name ?? '')
    setDeptCode(dept?.code ?? '')
    setDeptOpen(true)
  }

  async function handleSaveDepartment(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setActionError(null)
    setFeedback(null)

    try {
      await upsertDepartment({
        id: editingDept?.id,
        name: deptName,
        code: deptCode,
      })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-departments'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['locations-directory'] }),
      ])
      setFeedback(`Saved department "${deptName.trim()}".`)
      setDeptOpen(false)
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to save department.'
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteDepartment(dept: Department) {
    setActionError(null)
    setFeedback(null)
    try {
      await deleteDepartment(dept.id)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-departments'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['locations-directory'] }),
      ])
      setFeedback(`Deleted department "${dept.name}".`)
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to delete department.'
      )
    }
  }

  const loading =
    shelvesQuery.isLoading ||
    categoriesQuery.isLoading ||
    departmentsQuery.isLoading
  const hasError =
    shelvesQuery.isError || categoriesQuery.isError || departmentsQuery.isError

  return (
    <AppShell
      title="Departments & Shelves"
      primaryAction={
        <Button
          size="sm"
          onClick={() => {
            if (activeTab === 'shelves') openShelfModal()
            else if (activeTab === 'categories') openCategoryModal()
            else openDeptModal()
          }}
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
          {activeTab === 'shelves'
            ? 'Add Shelf'
            : activeTab === 'categories'
              ? 'Add Category'
              : 'Add Department'}
        </Button>
      }
    >
      {loading ? (
        <DashboardSkeleton />
      ) : hasError ? (
        <ErrorState
          message="Unable to load location, category, and department records."
          onRetry={() => {
            void shelvesQuery.refetch()
            void categoriesQuery.refetch()
            void departmentsQuery.refetch()
          }}
        />
      ) : (
        <div className="space-y-5">
          {feedback ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-xs text-[#065F46]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{feedback}</span>
            </div>
          ) : null}

          {actionError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{actionError}</span>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2 border-b border-[#E5E7EB] pb-3">
            <Button
              type="button"
              variant={activeTab === 'shelves' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setActiveTab('shelves')}
            >
              <MapPin className="h-3.5 w-3.5" strokeWidth={1.75} />
              Shelves ({shelvesQuery.data?.length ?? 0})
            </Button>
            <Button
              type="button"
              variant={activeTab === 'categories' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setActiveTab('categories')}
            >
              <FolderTree className="h-3.5 w-3.5" strokeWidth={1.75} />
              Categories ({categoriesQuery.data?.length ?? 0})
            </Button>
            <Button
              type="button"
              variant={activeTab === 'departments' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setActiveTab('departments')}
            >
              <Building2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              Departments ({departmentsQuery.data?.length ?? 0})
            </Button>
          </div>

          {activeTab === 'shelves' ? (
            <Card>
              <CardHeader className="border-b border-[#E5E7EB]">
                <CardTitle>Physical Shelf Directory &amp; Map Coordinates</CardTitle>
                <CardDescription>
                  Configure floor labels, section/rack codes, and SVG map coordinates.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {(shelvesQuery.data ?? []).length === 0 ? (
                  <div className="p-5">
                    <EmptyState
                      icon={MapPin}
                      title="No shelves configured"
                      description="Create shelf locations for copy assignment and floor navigation."
                    />
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[#E5E7EB] bg-[#FAF9F6] text-xs font-medium text-[#6B7280]">
                        <tr>
                          <th className="px-5 py-2.5">Display Label</th>
                          <th className="px-5 py-2.5">Site &amp; Floor</th>
                          <th className="px-5 py-2.5">Section</th>
                          <th className="px-5 py-2.5">SVG Map</th>
                          <th className="px-5 py-2.5">Status</th>
                          <th className="px-5 py-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB]">
                        {(shelvesQuery.data ?? []).map((shelf) => (
                          <tr key={shelf.id}>
                            <td className="tabular-mono px-5 py-3 text-xs font-medium text-[#111827]">
                              {shelf.display_label}
                            </td>
                            <td className="px-5 py-3 text-xs text-[#4B5563]">
                              {shelf.site_name} · {shelf.floor_label}
                            </td>
                            <td className="px-5 py-3 text-xs text-[#4B5563]">
                              {shelf.section_name} ({shelf.section_code})
                            </td>
                            <td className="tabular-mono px-5 py-3 text-xs text-[#6B7280]">
                              {shelf.map_floor_id &&
                              shelf.map_x !== null &&
                              shelf.map_y !== null
                                ? `${shelf.map_floor_id} (${shelf.map_x}, ${shelf.map_y})`
                                : 'Unmapped'}
                            </td>
                            <td className="px-5 py-3">
                              <StatusBadge
                                tone={shelf.active ? 'available' : 'maintenance'}
                                label={shelf.active ? 'Active' : 'Inactive'}
                              />
                            </td>
                            <td className="px-5 py-3 text-right">
                              <div className="inline-flex gap-2">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => openShelfModal(shelf)}
                                >
                                  Edit
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => void handleToggleShelf(shelf)}
                                >
                                  {shelf.active ? 'Deactivate' : 'Activate'}
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : null}

          {activeTab === 'categories' ? (
            <Card>
              <CardHeader className="border-b border-[#E5E7EB]">
                <CardTitle>Subject Categories</CardTitle>
                <CardDescription>
                  Classification taxonomy shared across physical catalogue, digital
                  library, and student recommendations.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {(categoriesQuery.data ?? []).length === 0 ? (
                  <div className="p-5">
                    <EmptyState
                      icon={FolderTree}
                      title="No categories configured"
                      description="Add subject categories for books and digital resources."
                    />
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[#E5E7EB] bg-[#FAF9F6] text-xs font-medium text-[#6B7280]">
                        <tr>
                          <th className="px-5 py-2.5">Name</th>
                          <th className="px-5 py-2.5">Description</th>
                          <th className="px-5 py-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB]">
                        {(categoriesQuery.data ?? []).map((cat) => (
                          <tr key={cat.id}>
                            <td className="px-5 py-3 font-medium text-[#111827]">
                              {cat.name}
                            </td>
                            <td className="px-5 py-3 text-xs text-[#4B5563]">
                              {cat.description ?? '—'}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <div className="inline-flex gap-2">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => openCategoryModal(cat)}
                                >
                                  Edit
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => void handleDeleteCategory(cat)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : null}

          {activeTab === 'departments' ? (
            <Card>
              <CardHeader className="border-b border-[#E5E7EB]">
                <CardTitle>Academic Departments</CardTitle>
                <CardDescription>
                  Institutional departments linked to member profiles and restricted
                  digital collections.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {(departmentsQuery.data ?? []).length === 0 ? (
                  <div className="p-5">
                    <EmptyState
                      icon={Building2}
                      title="No departments configured"
                      description="Add campus departments to organize members."
                    />
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[#E5E7EB] bg-[#FAF9F6] text-xs font-medium text-[#6B7280]">
                        <tr>
                          <th className="px-5 py-2.5">Department Name</th>
                          <th className="px-5 py-2.5">Code</th>
                          <th className="px-5 py-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB]">
                        {(departmentsQuery.data ?? []).map((dept) => (
                          <tr key={dept.id}>
                            <td className="px-5 py-3 font-medium text-[#111827]">
                              {dept.name}
                            </td>
                            <td className="tabular-mono px-5 py-3 text-xs text-[#374151]">
                              {dept.code ?? '—'}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <div className="inline-flex gap-2">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => openDeptModal(dept)}
                                >
                                  Edit
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => void handleDeleteDepartment(dept)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : null}
        </div>
      )}

      {/* Shelf Dialog */}
      <Dialog open={shelfOpen} onOpenChange={setShelfOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingShelf ? 'Edit Shelf Location' : 'Add Shelf Location'}
            </DialogTitle>
            <DialogDescription>
              Define hierarchy details and optional floor plan coordinates.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSaveShelf(e)} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="shelf-site">Site Name</Label>
                <Input
                  id="shelf-site"
                  required
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="shelf-floor">Floor Label</Label>
                <Input
                  id="shelf-floor"
                  required
                  value={floorLabel}
                  onChange={(e) => setFloorLabel(e.target.value)}
                  placeholder="Floor 2"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="shelf-sec-code">Section Code</Label>
                <Input
                  id="shelf-sec-code"
                  required
                  className="font-mono"
                  value={sectionCode}
                  onChange={(e) => setSectionCode(e.target.value)}
                  placeholder="CS"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="shelf-sec-name">Section Name</Label>
                <Input
                  id="shelf-sec-name"
                  required
                  value={sectionName}
                  onChange={(e) => setSectionName(e.target.value)}
                  placeholder="Computer Science Wing"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="shelf-rack">Rack Code</Label>
                <Input
                  id="shelf-rack"
                  required
                  className="font-mono"
                  value={rackCode}
                  onChange={(e) => setRackCode(e.target.value)}
                  placeholder="CS-01"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="shelf-code">Shelf Code</Label>
                <Input
                  id="shelf-code"
                  required
                  className="font-mono"
                  value={shelfCode}
                  onChange={(e) => setShelfCode(e.target.value)}
                  placeholder="S01"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="shelf-label">Display Label</Label>
                <Input
                  id="shelf-label"
                  className="font-mono"
                  value={displayLabel}
                  onChange={(e) => setDisplayLabel(e.target.value)}
                  placeholder="F2 · CS · R01 · S01"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="shelf-map-floor">SVG Map Floor</Label>
                <Select
                  id="shelf-map-floor"
                  value={mapFloorId}
                  onChange={(e) => setMapFloorId(e.target.value)}
                >
                  <option value="">Unmapped</option>
                  <option value="floor-1">floor-1</option>
                  <option value="floor-2">floor-2</option>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="shelf-map-x">Map X</Label>
                  <Input
                    id="shelf-map-x"
                    type="number"
                    className="tabular-mono"
                    value={mapX}
                    onChange={(e) => setMapX(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="shelf-map-y">Map Y</Label>
                  <Input
                    id="shelf-map-y"
                    type="number"
                    className="tabular-mono"
                    value={mapY}
                    onChange={(e) => setMapY(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <label className="flex items-center gap-2 pt-1 text-xs text-[#374151]">
              <input
                type="checkbox"
                checked={shelfActive}
                onChange={(e) => setShelfActive(e.target.checked)}
                className="h-4 w-4 accent-[#1E3A5F]"
              />
              Shelf is active for copy assignment
            </label>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShelfOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save Shelf'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Category Dialog */}
      <Dialog open={catOpen} onOpenChange={setCatOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingCat ? 'Edit Category' : 'Add Category'}
            </DialogTitle>
            <DialogDescription>
              Organize catalogue titles and student reading interests.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSaveCategory(e)} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="cat-name">Category Name</Label>
              <Input
                id="cat-name"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cat-desc">Description</Label>
              <Input
                id="cat-desc"
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCatOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save Category'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Department Dialog */}
      <Dialog open={deptOpen} onOpenChange={setDeptOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingDept ? 'Edit Department' : 'Add Department'}
            </DialogTitle>
            <DialogDescription>
              Assign academic departments for campus members and resources.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSaveDepartment(e)} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="dept-name">Department Name</Label>
              <Input
                id="dept-name"
                required
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="dept-code">Code</Label>
              <Input
                id="dept-code"
                className="font-mono"
                value={deptCode}
                onChange={(e) => setDeptCode(e.target.value)}
                placeholder="CSE"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeptOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save Department'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AppShell>
  )
}
