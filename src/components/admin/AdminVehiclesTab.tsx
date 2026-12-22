import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Car,
  Edit3,
  Eye,
  EyeOff,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { Language, VehicleRecord } from '../../types/store';
import { sanitizeVehicleSlug } from '../../utils/adminLogic';
import { resolveUploadedPreviewImage } from '../../services/apiService';

interface AdminVehiclesTabProps {
  lang: Language;
  vehicles: VehicleRecord[];
  onSaveVehicle: (vehicle: {
    id?: number;
    slug: string;
    name: { fa: string; tr: string; en: string };
    shortName?: { fa: string; tr: string; en: string };
    yearRange: string;
    engineSummary?: string;
    imagePath?: string | null;
    autoGenerateImage?: boolean;
    sortOrder: number;
    isActive: boolean;
  }) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onToggleVehicleActive: (
    id: number,
    nextIsActive: boolean
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onDeleteVehicle: (id: number) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onUploadWebp: (file: File) => Promise<{ ok: boolean; url?: string; error?: string }>;
  onGenerateStudioVisual: (input: {
    kind: 'vehicle';
    slug: string;
    label: string;
    subtitle?: string;
  }) => Promise<{ ok: boolean; url?: string; error?: string }>;
  onToast: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminVehiclesTab: React.FC<AdminVehiclesTabProps> = ({
  lang,
  vehicles,
  onSaveVehicle,
  onToggleVehicleActive,
  onDeleteVehicle,
  onUploadWebp,
  onGenerateStudioVisual,
  onToast,
  onError,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [slug, setSlug] = useState('');
  const [nameFa, setNameFa] = useState('');
  const [nameTr, setNameTr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [shortFa, setShortFa] = useState('');
  const [shortTr, setShortTr] = useState('');
  const [shortEn, setShortEn] = useState('');
  const [yearRange, setYearRange] = useState('2015–2026');
  const [engineSummary, setEngineSummary] = useState('');
  const [imagePath, setImagePath] = useState<string | null>(null);
  const [sortOrder, setSortOrder] = useState(13);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<VehicleRecord | null>(null);

  const openCreate = () => {
    setEditingId(undefined);
    setSlug('');
    setNameFa('');
    setNameTr('');
    setNameEn('');
    setShortFa('');
    setShortTr('');
    setShortEn('');
    setYearRange('2018–2026');
    setEngineSummary('TCe · EDC / CVT');
    setImagePath(null);
    setSortOrder(vehicles.length + 1);
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (v: VehicleRecord) => {
    setEditingId(v.id);
    setSlug(v.slug);
    setNameFa(v.name.fa);
    setNameTr(v.name.tr);
    setNameEn(v.name.en);
    setShortFa(v.shortName?.fa || v.name.fa);
    setShortTr(v.shortName?.tr || v.name.tr);
    setShortEn(v.shortName?.en || v.name.en);
    setYearRange(v.yearRange || '2010–2026');
    setEngineSummary(v.engineSummary || '');
    setImagePath(v.imagePath ?? null);
    setSortOrder(v.sortOrder);
    setIsActive(v.isActive);
    setModalOpen(true);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await onUploadWebp(file);
      if (!res.ok || !res.url) {
        onError(res.error || 'WebP upload failed.');
      } else {
        setImagePath(res.url);
        onToast(lang === 'fa' ? 'تصویر WebP خودرو با موفقیت آپلود شد.' : 'Vehicle WebP uploaded.');
      }
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAutoGenerateVisual = async () => {
    const resolvedSlug = sanitizeVehicleSlug(slug || shortEn || nameEn || 'renault-model') || 'renault-model';
    setGenerating(true);
    try {
      const res = await onGenerateStudioVisual({
        kind: 'vehicle',
        slug: resolvedSlug,
        label: shortEn.trim() || nameEn.trim() || nameFa.trim() || 'Renault Studio',
        subtitle: yearRange.trim() || 'RENAULT STUDIO',
      });
      if (!res.ok || !res.url) {
        onError(res.error || 'Failed to generate dark-studio visual.');
      } else {
        setImagePath(res.url);
        onToast(
          lang === 'fa'
            ? 'تصویر استودیویی مشکی-طلایی WebP خودرو به صورت خودکار تولید شد.'
            : 'Dark-studio WebP vehicle visual generated automatically.'
        );
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedSlug = sanitizeVehicleSlug(slug || shortEn || nameEn);
    if (!resolvedSlug) {
      onError(
        lang === 'fa'
          ? 'شناسه انگلیسی (Slug) معتبر برای مدل خودرو وارد کنید (مثال: clio-5).'
          : 'Enter a valid lowercase vehicle slug (e.g. clio-5).'
      );
      return;
    }
    setSaving(true);
    try {
      const res = await onSaveVehicle({
        id: editingId,
        slug: resolvedSlug,
        name: {
          fa: nameFa.trim(),
          tr: nameTr.trim() || nameEn.trim() || nameFa.trim(),
          en: nameEn.trim() || nameFa.trim(),
        },
        shortName: {
          fa: shortFa.trim() || nameFa.trim(),
          tr: shortTr.trim() || nameTr.trim() || nameEn.trim() || nameFa.trim(),
          en: shortEn.trim() || nameEn.trim() || nameFa.trim(),
        },
        yearRange: yearRange.trim() || '2015–2026',
        engineSummary: engineSummary.trim(),
        imagePath,
        autoGenerateImage: !imagePath,
        sortOrder,
        isActive,
      });
      if (!res.ok) {
        onError(res.error || 'Failed to save vehicle.');
        return;
      }
      setModalOpen(false);
      onToast(
        res.message ||
          (lang === 'fa'
            ? 'مدل خودرو ذخیره شد و بلافاصله در فروشگاه اعمال گردید.'
            : 'Vehicle model saved and synced to storefront.')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleReorder = async (v: VehicleRecord, direction: -1 | 1) => {
    setBusyId(v.id);
    try {
      const nextSort = Math.max(1, v.sortOrder + direction);
      const res = await onSaveVehicle({
        id: v.id,
        slug: v.slug,
        name: v.name,
        shortName: v.shortName,
        yearRange: v.yearRange,
        engineSummary: v.engineSummary,
        imagePath: v.imagePath,
        sortOrder: nextSort,
        isActive: v.isActive,
      });
      if (res.ok) {
        onToast(lang === 'fa' ? 'ترتیب نمایش مدل خودرو به‌روز شد.' : 'Vehicle display order updated.');
      } else if (res.error) {
        onError(res.error);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (v: VehicleRecord) => {
    setBusyId(v.id);
    try {
      const nextActive = !v.isActive;
      const res = await onToggleVehicleActive(v.id, nextActive);
      if (res.ok) {
        onToast(
          res.message ||
            (nextActive
              ? lang === 'fa'
                ? `خودرو «${v.name.fa}» فعال شد.`
                : lang === 'tr'
                ? `"${v.name.tr}" yeniden aktifleştirildi.`
                : `Vehicle "${v.name.en}" re-enabled.`
              : lang === 'fa'
              ? `خودرو «${v.name.fa}» به صورت موقت مخفی شد.`
              : lang === 'tr'
              ? `"${v.name.tr}" geçici olarak gizlendi.`
              : `Vehicle "${v.name.en}" temporarily hidden.`)
        );
      } else {
        onError(res.error || 'Failed to update vehicle visibility.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const confirmDeleteVehicle = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      const res = await onDeleteVehicle(deleteTarget.id);
      if (res.ok) {
        setDeleteTarget(null);
        onToast(res.message || (lang === 'fa' ? 'مدل خودرو حذف شد.' : 'Vehicle deleted.'));
      } else {
        onError(res.error || 'Cannot delete vehicle.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const filteredVehicles = vehicles.filter((v) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      v.slug.toLowerCase().includes(q) ||
      v.name.fa.toLowerCase().includes(q) ||
      v.name.tr.toLowerCase().includes(q) ||
      v.name.en.toLowerCase().includes(q) ||
      (v.yearRange || '').toLowerCase().includes(q)
    );
  });

  const resolvedPreviewSrc = resolveUploadedPreviewImage(imagePath);

  return (
    <section data-testid="admin-vehicles-tab" className="space-y-4 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#111622] border border-slate-800 rounded-2xl p-4 min-w-0">
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
            <Car className="w-4 h-4 text-[#F7C300] shrink-0" />
            <span>
              {lang === 'fa'
                ? 'مدیریت مدل‌های خودروی رنو (همگام‌سازی زنده MySQL)'
                : lang === 'tr'
                ? 'Renault Araç Modelleri Yönetimi (Canlı MySQL)'
                : 'Renault Vehicles CRUD Management (Live MySQL Sync)'}
            </span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {lang === 'fa'
              ? 'افزودن، ویرایش، مرتب‌سازی یا حذف مدل‌های رنو با تولید خودکار تصویر استودیویی WebP مشکی و طلایی (#0D0D0D / #F7C300)'
              : lang === 'tr'
              ? 'Otomatik koyu stüdyo WebP görsel üretimi ile Renault araç modellerini ekleyin, düzenleyin veya silin'
              : 'Add, edit, reorder, or delete Renault vehicle models with automatic dark-studio WebP visual generation'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-56 min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={lang === 'fa' ? 'جستجوی مدل خودرو...' : lang === 'tr' ? 'Araç modeli ara...' : 'Search vehicles...'}
              className="w-full rounded-xl bg-[#090C12] border border-slate-700 ps-8 pe-3 py-2 text-xs text-white focus:border-[#F7C300] focus:outline-none"
            />
          </div>
          <button
            type="button"
            data-testid="admin-add-vehicle-btn"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl btn-3d-amber text-xs font-extrabold cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>
              {lang === 'fa'
                ? 'افزودن خودروی جدید'
                : lang === 'tr'
                ? 'Yeni Araç Ekle'
                : 'Add Vehicle'}
            </span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 min-w-0">
        {filteredVehicles.map((v) => {
          const imgSrc = resolveUploadedPreviewImage(v.imagePath);
          return (
            <div
              key={v.id}
              data-testid={`admin-vehicle-card-${v.slug}`}
              className={`rounded-2xl bg-[#0D0D0D] border transition-colors overflow-hidden flex flex-col min-w-0 ${
                v.isActive
                  ? 'border-slate-800 hover:border-[#F7C300]/50'
                  : 'border-amber-700/60 hover:border-amber-500/80'
              }`}
            >
              <div className="relative h-40 w-full bg-[#0D0D0D] border-b border-slate-800/80 overflow-hidden flex items-center justify-center">
                {imgSrc ? (
                  <img
                    src={imgSrc}
                    alt={v.name[lang]}
                    width={480}
                    height={320}
                    loading="lazy"
                    decoding="async"
                    className={`w-full h-full object-cover transition-opacity ${
                      v.isActive ? 'opacity-100' : 'opacity-45 grayscale-[35%]'
                    }`}
                  />
                ) : (
                  <Car className="w-12 h-12 text-[#F7C300]/50" />
                )}
                <div className="absolute top-2.5 inset-x-2.5 flex items-start justify-between gap-2 pointer-events-none">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span dir="ltr" className="px-2 py-0.5 rounded bg-black/85 border border-[#F7C300]/40 text-[#F7C300] font-mono text-[10px] font-bold">
                      #{v.sortOrder} · {v.slug}
                    </span>
                    <span
                      data-testid={`admin-vehicle-status-${v.slug}`}
                      className={`px-2 py-0.5 rounded text-[10px] font-extrabold border ${
                        v.isActive
                          ? 'bg-emerald-950/90 border-emerald-600/50 text-emerald-300'
                          : 'bg-amber-950/95 border-amber-500/60 text-amber-200'
                      }`}
                    >
                      {v.isActive
                        ? lang === 'fa'
                          ? 'فعال'
                          : lang === 'tr'
                          ? 'Aktif'
                          : 'Active'
                        : lang === 'fa'
                        ? 'غیرفعال موقت / مخفی'
                        : lang === 'tr'
                        ? 'Geçici Pasif / Gizli'
                        : 'Temporarily Disabled / Hidden'}
                    </span>
                  </div>
                  <span dir="ltr" className="shrink-0 px-2 py-0.5 rounded bg-black/85 text-slate-200 font-mono text-[10px] font-bold">
                    {v.yearRange}
                  </span>
                </div>
                <div className="absolute bottom-2 end-2 px-2 py-0.5 rounded bg-black/85 text-slate-200 text-[10px] font-bold">
                  {v.partsCount ?? 0} {lang === 'fa' ? 'قطعه' : lang === 'tr' ? 'parça' : 'parts'}
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-black text-white truncate">{v.name.fa}</h3>
                  <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                    {v.name.tr} · {v.name.en}
                  </p>
                  {v.engineSummary && (
                    <p dir="ltr" className="text-[10px] font-mono text-[#F7C300]/80 mt-1 truncate">
                      {v.engineSummary}
                    </p>
                  )}
                  {!v.isActive && (
                    <p className="mt-1.5 text-[10.5px] font-semibold text-amber-300/90">
                      {lang === 'fa'
                        ? 'این خودرو و قطعات وابسته آن موقتاً در فروشگاه مخفی هستند.'
                        : lang === 'tr'
                        ? 'Bu araç ve bağlı parçaları mağazada geçici olarak gizlidir.'
                        : 'This vehicle and its scoped parts are temporarily hidden on the storefront.'}
                    </p>
                  )}
                </div>

                {/* Primary Reversible Temporary Disable / Re-enable Toggle */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={v.isActive}
                  data-testid={`admin-vehicle-toggle-${v.slug}`}
                  disabled={busyId === v.id}
                  onClick={() => handleToggleActive(v)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-50 ${
                    v.isActive
                      ? 'bg-[#151A25] hover:bg-amber-950/50 border-slate-700 hover:border-amber-500/60 text-slate-100'
                      : 'bg-emerald-950/60 hover:bg-emerald-900/70 border-emerald-600/60 text-emerald-200'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    {v.isActive ? (
                      <EyeOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    ) : (
                      <Eye className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    )}
                    <span className="truncate">
                      {v.isActive
                        ? lang === 'fa'
                          ? 'غیرفعال موقت / مخفی‌سازی'
                          : lang === 'tr'
                          ? 'Geçici Gizle / Pasifleştir'
                          : 'Temporarily Disable / Hide'
                        : lang === 'fa'
                        ? 'فعال‌سازی مجدد در فروشگاه'
                        : lang === 'tr'
                        ? 'Mağazada Yeniden Aktifleştir'
                        : 'Re-enable on Storefront'}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`w-9 h-5 rounded-full p-0.5 flex items-center transition-colors shrink-0 ${
                      v.isActive ? 'bg-emerald-500 justify-end' : 'bg-slate-600 justify-start'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white shadow" />
                  </span>
                </button>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={busyId === v.id}
                      onClick={() => handleReorder(v, -1)}
                      aria-label={`Move ${v.slug} up`}
                      className="p-1.5 rounded-lg bg-[#161B26] border border-slate-700 text-slate-200 hover:border-[#F7C300] cursor-pointer disabled:opacity-40"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={busyId === v.id}
                      onClick={() => handleReorder(v, 1)}
                      aria-label={`Move ${v.slug} down`}
                      className="p-1.5 rounded-lg bg-[#161B26] border border-slate-700 text-slate-200 hover:border-[#F7C300] cursor-pointer disabled:opacity-40"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(v)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#F7C300]" />
                      <span>{lang === 'fa' ? 'ویرایش' : lang === 'tr' ? 'Düzenle' : 'Edit'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === v.id}
                      onClick={() => setDeleteTarget(v)}
                      title={
                        lang === 'fa'
                          ? 'حذف دائمی (توصیه می‌شود از غیرفعال موقت استفاده کنید)'
                          : lang === 'tr'
                          ? 'Kalıcı sil (geçici gizleme önerilir)'
                          : 'Permanent delete (temporary disable recommended)'
                      }
                      aria-label={`Permanently delete ${v.slug}`}
                      className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950/70 border border-slate-800 hover:border-rose-700/60 text-slate-400 hover:text-rose-300 transition-colors cursor-pointer disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create / Edit Vehicle Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="admin-vehicle-modal"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-[#111622] border border-[#F7C300]/45 p-5 space-y-4 shadow-2xl my-auto">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-black text-white">
                {editingId
                  ? lang === 'fa'
                    ? 'ویرایش مدل خودروی رنو'
                    : 'Edit Renault Vehicle'
                  : lang === 'fa'
                  ? 'ثبت خودروی رنو جدید با تصویر استودیویی خودکار'
                  : 'Create New Renault Vehicle'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">
                    {lang === 'fa' ? 'نام فارسی خودرو *' : 'Persian Vehicle Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={nameFa}
                    onChange={(e) => setNameFa(e.target.value)}
                    placeholder="لوازم یدکی رنو کلیو ۵"
                    className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2 text-white focus:border-[#F7C300] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">
                    {lang === 'fa' ? 'نام انگلیسی خودرو *' : 'English Vehicle Name *'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={nameEn}
                    onChange={(e) => {
                      setNameEn(e.target.value);
                      if (!editingId && !slug) {
                        setSlug(sanitizeVehicleSlug(e.target.value));
                      }
                    }}
                    placeholder="Renault Clio 5"
                    className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2 text-white focus:border-[#F7C300] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">
                    {lang === 'fa' ? 'نام ترکی استانبولی' : 'Turkish Vehicle Name'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={nameTr}
                    onChange={(e) => setNameTr(e.target.value)}
                    placeholder="Renault Clio 5 Yedek Parça"
                    className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2 text-white focus:border-[#F7C300] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">
                    {lang === 'fa' ? 'شناسه یکتا (Slug انگلیسی) *' : 'Vehicle Slug (a-z, 0-9, -) *'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="clio-5"
                    className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2 font-mono text-white focus:border-[#F7C300] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">
                    {lang === 'fa' ? 'عنوان کوتاه کارت (فارسی)' : 'Short Card Label (FA)'}
                  </label>
                  <input
                    type="text"
                    value={shortFa}
                    onChange={(e) => setShortFa(e.target.value)}
                    placeholder="کلیو ۵"
                    className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-1.5 text-white focus:border-[#F7C300] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">
                    {lang === 'fa' ? 'عنوان کوتاه (ترکی)' : 'Short Card Label (TR)'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={shortTr}
                    onChange={(e) => setShortTr(e.target.value)}
                    placeholder="Clio 5"
                    className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-1.5 text-white focus:border-[#F7C300] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">
                    {lang === 'fa' ? 'عنوان کوتاه (انگلیسی)' : 'Short Card Label (EN)'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={shortEn}
                    onChange={(e) => setShortEn(e.target.value)}
                    placeholder="Clio 5"
                    className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-1.5 text-white focus:border-[#F7C300] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">
                    {lang === 'fa' ? 'بازه سال تولید (Year Range)' : 'Production Year Range'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={yearRange}
                    onChange={(e) => setYearRange(e.target.value)}
                    placeholder="2019–2026"
                    className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2 font-mono text-white focus:border-[#F7C300] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">
                    {lang === 'fa' ? 'خلاصه موتور و گیربکس' : 'Engine / Gearbox Summary'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={engineSummary}
                    onChange={(e) => setEngineSummary(e.target.value)}
                    placeholder="1.0 TCe · 1.3 TCe · EDC"
                    className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2 font-mono text-white focus:border-[#F7C300] focus:outline-none"
                  />
                </div>
              </div>

              {/* Automatic Dark-Studio Matching WebP Visual Section */}
              <div className="rounded-xl bg-[#090C12] border border-slate-800 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#F7C300] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'fa'
                        ? 'تصویر استودیویی خودرو (آپلود یا تولید خودکار WebP)'
                        : 'Dark-Studio Vehicle Visual (Upload or Auto-Generate WebP)'}
                    </span>
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={generating}
                      onClick={handleAutoGenerateVisual}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F7C300]/15 border border-[#F7C300]/50 hover:bg-[#F7C300]/25 text-[#F7C300] font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>
                        {generating
                          ? '...'
                          : lang === 'fa'
                          ? 'تولید خودکار تصویر استودیویی WebP'
                          : 'Auto-Generate Matching WebP Visual'}
                      </span>
                    </button>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer">
                      <Upload className="w-3.5 h-3.5 text-[#F7C300]" />
                      <span>{uploading ? '...' : lang === 'fa' ? 'آپلود تصویر (→ WebP)' : 'Upload Image (→ WebP)'}</span>
                      <input
                        type="file"
                        accept="image/webp,image/jpeg,image/png,.webp,.jpg,.jpeg,.png"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                  <div className="h-28 rounded-xl overflow-hidden border border-[#F7C300]/40 bg-[#0D0D0D] flex items-center justify-center">
                    {resolvedPreviewSrc ? (
                      <img
                        src={resolvedPreviewSrc}
                        alt={nameEn || 'Vehicle preview'}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="text-center px-2 text-[10px] text-slate-400">
                        <Car className="w-7 h-7 text-[#F7C300]/70 mx-auto mb-1" />
                        <span>
                          {lang === 'fa'
                            ? 'تولید خودکار هنگام ذخیره'
                            : 'Auto-generated on save'}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="sm:col-span-2 space-y-1.5 text-[11px] text-slate-400">
                    <p>
                      {lang === 'fa'
                        ? 'تصاویر JPEG/PNG/WebP به‌صورت خودکار به WebP سبک در مسیر /uploads/webp/vehicles/ تبدیل می‌شوند. در صورت خالی ماندن، تصویر استودیویی مشکی مات و طلایی رنو خودکار تولید می‌شود.'
                        : 'Uploaded JPEG/PNG/WebP files are automatically converted to lightweight .webp in /uploads/webp/vehicles/. If left blank, a matching dark matte-black & metallic gold studio .webp is generated automatically on save.'}
                    </p>
                    {imagePath && (
                      <div dir="ltr" className="font-mono text-[10px] text-slate-300 truncate bg-[#111622] px-2.5 py-1 rounded border border-slate-800">
                        {imagePath}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-slate-300 font-bold">
                    <span>{lang === 'fa' ? 'ترتیب نمایش:' : 'Sort Order:'}</span>
                    <input
                      type="number"
                      min={0}
                      max={999}
                      dir="ltr"
                      value={sortOrder}
                      onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
                      className="w-20 rounded-lg bg-[#090C12] border border-slate-700 px-2.5 py-1.5 font-mono text-white"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-slate-300 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="accent-[#F7C300]"
                    />
                    <span>{lang === 'fa' ? 'نمایش در فروشگاه' : 'Visible in Storefront'}</span>
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 rounded-xl btn-3d-dark font-bold cursor-pointer"
                  >
                    {lang === 'fa' ? 'انصراف' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 rounded-xl btn-3d-amber font-extrabold cursor-pointer disabled:opacity-60"
                  >
                    {saving
                      ? lang === 'fa'
                        ? 'در حال ذخیره...'
                        : 'Saving...'
                      : lang === 'fa'
                      ? 'ذخیره خودرو'
                      : 'Save Vehicle'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Safe Vehicle Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="admin-vehicle-delete-modal"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#111622] border border-rose-500/45 p-5 space-y-4 shadow-2xl my-auto">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-rose-300">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="text-sm font-black text-white">
                  {lang === 'fa'
                    ? 'تأیید حذف مدل خودرو'
                    : lang === 'tr'
                    ? 'Araç Modelini Sil'
                    : 'Confirm Delete Vehicle'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-300 space-y-2">
              <p>
                {lang === 'fa'
                  ? `آیا از حذف «${deleteTarget.name.fa}» (${deleteTarget.slug}) اطمینان دارید؟`
                  : lang === 'tr'
                  ? `"${deleteTarget.name.tr}" (${deleteTarget.slug}) modelini silmek istediğinize emin misiniz?`
                  : `Are you sure you want to delete "${deleteTarget.name.en}" (${deleteTarget.slug})?`}
              </p>
              <p className="text-[11px] text-slate-400">
                {lang === 'fa'
                  ? 'قطعات ثبت‌شده در انبار حفظ می‌شوند و فقط مدل خودرو از فهرست فیلتر فروشگاه حذف خواهد شد.'
                  : lang === 'tr'
                  ? 'Kayıtlı yedek parçalar korunur; yalnızca araç modeli mağaza filtresinden kaldırılır.'
                  : 'Existing spare parts remain preserved safely (vehicle_id set to NULL); only the vehicle entry is removed.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 rounded-xl btn-3d-dark text-xs font-bold cursor-pointer"
              >
                {lang === 'fa' ? 'انصراف' : lang === 'tr' ? 'İptal' : 'Cancel'}
              </button>
              {deleteTarget.isActive && (
                <button
                  type="button"
                  disabled={busyId === deleteTarget.id}
                  onClick={async () => {
                    const target = deleteTarget;
                    setDeleteTarget(null);
                    await handleToggleActive(target);
                  }}
                  className="px-3.5 py-2 rounded-xl btn-3d-amber text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {lang === 'fa'
                    ? 'غیرفعال موقت (پیشنهادی)'
                    : lang === 'tr'
                    ? 'Geçici Gizle (Önerilen)'
                    : 'Temporarily Hide (Recommended)'}
                </button>
              )}
              <button
                type="button"
                disabled={busyId === deleteTarget.id}
                onClick={confirmDeleteVehicle}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-extrabold text-white cursor-pointer disabled:opacity-50"
              >
                {lang === 'fa' ? 'حذف دائمی' : lang === 'tr' ? 'Kalıcı Sil' : 'Permanent Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
