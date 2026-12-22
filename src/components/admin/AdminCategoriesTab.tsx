import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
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
import { CategoryRecord, Language, SvgDiagramType } from '../../types/store';
import { sanitizeCategorySlug, STUDIO_VISUAL_PRESETS } from '../../utils/adminLogic';
import { resolveUploadedPreviewImage } from '../../services/apiService';

const StudioAutomotiveVector: React.FC<{ type: SvgDiagramType }> = ({ type }) => {
  return (
    <svg
      viewBox="0 0 180 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-full"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`goldRim-${type}`} x1="0" y1="0" x2="180" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE169" />
          <stop offset="50%" stopColor="#F7C300" />
          <stop offset="100%" stopColor="#C98A00" />
        </linearGradient>
        <linearGradient id={`steel-${type}`} x1="20" y1="15" x2="160" y2="105" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F4F4F5" />
          <stop offset="55%" stopColor="#A1A1AA" />
          <stop offset="100%" stopColor="#52525B" />
        </linearGradient>
      </defs>

      {type === 'brakes' ? (
        <g>
          <circle cx="90" cy="60" r="42" fill="#18181B" stroke={`url(#steel-${type})`} strokeWidth="5" />
          <circle cx="90" cy="60" r="30" stroke={`url(#goldRim-${type})`} strokeWidth="2.5" strokeDasharray="7 4" />
          <circle cx="90" cy="60" r="14" fill="#0D0D0D" stroke="#D4D4D8" strokeWidth="3" />
          <path d="M116 24 C132 34 138 50 135 72 L119 68 C122 54 118 42 108 35 Z" fill={`url(#goldRim-${type})`} />
        </g>
      ) : type === 'suspension' ? (
        <g>
          <rect x="83" y="16" width="14" height="88" rx="4" fill={`url(#steel-${type})`} />
          <path d="M62 32 L118 42 L62 52 L118 62 L62 72 L118 82 L62 92" stroke={`url(#goldRim-${type})`} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="70" y="14" width="40" height="10" rx="4" fill="#27272A" stroke={`url(#goldRim-${type})`} strokeWidth="2" />
          <rect x="72" y="96" width="36" height="10" rx="4" fill="#27272A" stroke="#A1A1AA" strokeWidth="2" />
        </g>
      ) : type === 'clutch' ? (
        <g>
          <circle cx="90" cy="60" r="40" fill="#18181B" stroke={`url(#steel-${type})`} strokeWidth="4" />
          <circle cx="90" cy="60" r="28" fill="#111113" stroke={`url(#goldRim-${type})`} strokeWidth="4" strokeDasharray="10 4" />
          <circle cx="90" cy="60" r="12" fill="#0D0D0D" stroke="#F7C300" strokeWidth="2.5" />
          <circle cx="90" cy="60" r="4" fill="#F7C300" />
        </g>
      ) : type === 'radiator' ? (
        <g>
          <rect x="34" y="24" width="112" height="72" rx="8" fill="#18181B" stroke={`url(#steel-${type})`} strokeWidth="4" />
          <line x1="48" y1="38" x2="132" y2="38" stroke={`url(#goldRim-${type})`} strokeWidth="2.5" />
          <line x1="48" y1="50" x2="132" y2="50" stroke="#A1A1AA" strokeWidth="2" />
          <line x1="48" y1="62" x2="132" y2="62" stroke={`url(#goldRim-${type})`} strokeWidth="2.5" />
          <line x1="48" y1="74" x2="132" y2="74" stroke="#A1A1AA" strokeWidth="2" />
          <line x1="48" y1="84" x2="132" y2="84" stroke={`url(#goldRim-${type})`} strokeWidth="2.5" />
          <rect x="128" y="14" width="14" height="10" rx="2" fill={`url(#goldRim-${type})`} />
        </g>
      ) : type === 'alternator' || type === 'ignition' ? (
        <g>
          <rect x="44" y="30" width="76" height="60" rx="14" fill="#18181B" stroke={`url(#steel-${type})`} strokeWidth="4" />
          <rect x="120" y="44" width="18" height="32" rx="4" fill={`url(#goldRim-${type})`} />
          <path d="M84 42 L72 62 H84 L78 80 L96 58 H84 Z" fill={`url(#goldRim-${type})`} />
        </g>
      ) : type === 'filters' ? (
        <g>
          <rect x="56" y="22" width="68" height="76" rx="10" fill="#18181B" stroke={`url(#steel-${type})`} strokeWidth="4" />
          <rect x="64" y="34" width="52" height="52" rx="4" fill="#0D0D0D" stroke={`url(#goldRim-${type})`} strokeWidth="2" />
          <line x1="76" y1="36" x2="76" y2="84" stroke="#F7C300" strokeWidth="2" opacity="0.8" />
          <line x1="90" y1="36" x2="90" y2="84" stroke="#F7C300" strokeWidth="2" opacity="0.8" />
          <line x1="104" y1="36" x2="104" y2="84" stroke="#F7C300" strokeWidth="2" opacity="0.8" />
        </g>
      ) : (
        /* timing / turbo / default precision automotive gear & turbine */
        <g>
          <circle cx="72" cy="60" r="30" fill="#18181B" stroke={`url(#steel-${type})`} strokeWidth="4" />
          <circle cx="72" cy="60" r="14" fill="#0D0D0D" stroke={`url(#goldRim-${type})`} strokeWidth="3" />
          <circle cx="122" cy="60" r="18" fill="#18181B" stroke={`url(#steel-${type})`} strokeWidth="3.5" />
          <circle cx="122" cy="60" r="6" fill={`url(#goldRim-${type})`} />
          <path d="M72 30 L122 42 M72 90 L122 78" stroke={`url(#goldRim-${type})`} strokeWidth="3" strokeDasharray="6 3" />
        </g>
      )}
    </svg>
  );
};

export const StudioCategoryVisual: React.FC<{
  imageWebp?: string | null;
  accentIcon: SvgDiagramType;
  alt: string;
  className?: string;
}> = ({ imageWebp, accentIcon, alt, className = 'w-full h-full' }) => {
  const resolved = resolveUploadedPreviewImage(imageWebp);
  if (resolved) {
    return (
      <img
        src={resolved}
        alt={alt}
        width={400}
        height={240}
        loading="lazy"
        decoding="async"
        className={`${className} object-cover`}
      />
    );
  }

  // Cohesive Dark-Studio Matte Black (#0D0D0D) + Metallic Gold (#F7C300) Auto-Styled Visual
  return (
    <div
      className={`${className} relative flex items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_28%,rgba(247,195,0,0.22)_0%,rgba(22,22,26,0.96)_54%,#0D0D0D_100%)]`}
    >
      <div className="pointer-events-none absolute inset-x-4 bottom-2 h-3 rounded-full bg-[#F7C300]/25 blur-md" />
      <div className="w-[78%] h-[78%] drop-shadow-[0_6px_14px_rgba(247,195,0,0.3)]">
        <StudioAutomotiveVector type={accentIcon} />
      </div>
    </div>
  );
};

interface AdminCategoriesTabProps {
  lang: Language;
  categories: CategoryRecord[];
  onSaveCategory: (cat: {
    id?: number;
    slug: string;
    name: { fa: string; tr: string; en: string };
    description?: { fa: string; tr: string; en: string };
    imageWebp?: string | null;
    autoGenerateImage?: boolean;
    accentIcon: SvgDiagramType;
    sortOrder: number;
    isActive: boolean;
  }) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onToggleCategoryActive: (
    id: number,
    nextIsActive: boolean
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onDeleteCategory: (
    id: number,
    options?: { deactivateIfInUse?: boolean; reassignToCategoryId?: number }
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onUploadWebp: (file: File) => Promise<{ ok: boolean; url?: string; error?: string }>;
  onGenerateStudioVisual: (input: {
    kind: 'category';
    slug: string;
    label: string;
    subtitle?: string;
  }) => Promise<{ ok: boolean; url?: string; error?: string }>;
  onToast: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminCategoriesTab: React.FC<AdminCategoriesTabProps> = ({
  lang,
  categories,
  onSaveCategory,
  onToggleCategoryActive,
  onDeleteCategory,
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
  const [descFa, setDescFa] = useState('');
  const [descTr, setDescTr] = useState('');
  const [descEn, setDescEn] = useState('');
  const [imageWebp, setImageWebp] = useState<string | null>(null);
  const [accentIcon, setAccentIcon] = useState<SvgDiagramType>('suspension');
  const [sortOrder, setSortOrder] = useState(10);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CategoryRecord | null>(null);
  const [reassignTargetId, setReassignTargetId] = useState<number>(0);

  const openCreate = () => {
    setEditingId(undefined);
    setSlug('');
    setNameFa('');
    setNameTr('');
    setNameEn('');
    setDescFa('');
    setDescTr('');
    setDescEn('');
    setImageWebp(null);
    setAccentIcon('turbo');
    setSortOrder(categories.length + 1);
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (cat: CategoryRecord) => {
    setEditingId(cat.id);
    setSlug(cat.slug);
    setNameFa(cat.name.fa);
    setNameTr(cat.name.tr);
    setNameEn(cat.name.en);
    setDescFa(cat.description?.fa || '');
    setDescTr(cat.description?.tr || '');
    setDescEn(cat.description?.en || '');
    setImageWebp(cat.imagePath ?? cat.imageWebp ?? null);
    setAccentIcon(cat.accentIcon || 'timing');
    setSortOrder(cat.sortOrder);
    setIsActive(cat.isActive);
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
        setImageWebp(res.url);
        onToast(lang === 'fa' ? 'تصویر WebP با موفقیت آپلود شد.' : 'WebP image uploaded.');
      }
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAutoGenerateVisual = async () => {
    const resolvedSlug = sanitizeCategorySlug(slug || nameEn || 'category') || 'category';
    setGenerating(true);
    try {
      const res = await onGenerateStudioVisual({
        kind: 'category',
        slug: resolvedSlug,
        label: nameEn.trim() || nameFa.trim() || 'Renault Category',
        subtitle: 'RENAULT OEM CATEGORY',
      });
      if (!res.ok || !res.url) {
        onError(res.error || 'Failed to generate dark-studio visual.');
      } else {
        setImageWebp(res.url);
        onToast(
          lang === 'fa'
            ? 'تصویر استودیویی مشکی-طلایی WebP دسته‌بندی تولید شد.'
            : 'Dark-studio WebP category visual generated.'
        );
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedSlug = sanitizeCategorySlug(slug || nameEn);
    if (!resolvedSlug) {
      onError(
        lang === 'fa'
          ? 'شناسه انگلیسی (Slug) معتبر برای دسته‌بندی وارد کنید (مثال: sensors-ecu).'
          : 'Enter a valid lowercase slug (e.g. sensors-ecu).'
      );
      return;
    }
    setSaving(true);
    try {
      const res = await onSaveCategory({
        id: editingId,
        slug: resolvedSlug,
        name: {
          fa: nameFa.trim(),
          tr: nameTr.trim() || nameEn.trim() || nameFa.trim(),
          en: nameEn.trim() || nameFa.trim(),
        },
        description: {
          fa: descFa.trim(),
          tr: descTr.trim(),
          en: descEn.trim(),
        },
        imageWebp,
        autoGenerateImage: !imageWebp,
        accentIcon,
        sortOrder,
        isActive,
      });
      if (!res.ok) {
        onError(res.error || 'Failed to save category.');
        return;
      }
      setModalOpen(false);
      onToast(
        res.message ||
          (lang === 'fa'
            ? 'دسته‌بندی ذخیره شد و بلافاصله در فروشگاه اعمال گردید.'
            : 'Category saved and synced to storefront.')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleReorder = async (cat: CategoryRecord, direction: -1 | 1) => {
    setBusyId(cat.id);
    try {
      const nextSort = Math.max(1, cat.sortOrder + direction);
      const res = await onSaveCategory({
        id: cat.id,
        slug: cat.slug,
        name: cat.name,
        description: cat.description,
        imageWebp: cat.imagePath ?? cat.imageWebp,
        accentIcon: cat.accentIcon,
        sortOrder: nextSort,
        isActive: cat.isActive,
      });
      if (res.ok) {
        onToast(lang === 'fa' ? 'ترتیب نمایش دسته‌بندی به‌روز شد.' : 'Category order updated.');
      } else if (res.error) {
        onError(res.error);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (cat: CategoryRecord) => {
    setBusyId(cat.id);
    try {
      const nextActive = !cat.isActive;
      const res = await onToggleCategoryActive(cat.id, nextActive);
      if (res.ok) {
        onToast(
          res.message ||
            (nextActive
              ? lang === 'fa'
                ? `دسته‌بندی «${cat.name.fa}» فعال شد.`
                : lang === 'tr'
                ? `"${cat.name.tr}" kategorisi yeniden aktifleştirildi.`
                : `Category "${cat.name.en}" re-enabled.`
              : lang === 'fa'
              ? `دسته‌بندی «${cat.name.fa}» به صورت موقت مخفی شد.`
              : lang === 'tr'
              ? `"${cat.name.tr}" kategorisi geçici olarak gizlendi.`
              : `Category "${cat.name.en}" temporarily hidden.`)
        );
      } else {
        onError(res.error || 'Failed to update category visibility.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const openDeleteModal = (cat: CategoryRecord) => {
    setDeleteTarget(cat);
    const firstAlternative = categories.find((c) => c.id !== cat.id && c.isActive) || categories.find((c) => c.id !== cat.id);
    setReassignTargetId(firstAlternative ? firstAlternative.id : 0);
  };

  const confirmDelete = async (mode: 'delete' | 'reassign' | 'deactivate') => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      const options =
        mode === 'reassign' && reassignTargetId
          ? { reassignToCategoryId: reassignTargetId }
          : mode === 'deactivate'
          ? { deactivateIfInUse: true }
          : {};
      const res = await onDeleteCategory(deleteTarget.id, options);
      if (res.ok) {
        setDeleteTarget(null);
        onToast(res.message || (lang === 'fa' ? 'دسته‌بندی به‌روز شد.' : 'Category updated.'));
      } else {
        onError(res.error || 'Cannot delete category.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const filteredCategories = categories.filter((cat) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      cat.slug.toLowerCase().includes(q) ||
      cat.name.fa.toLowerCase().includes(q) ||
      cat.name.tr.toLowerCase().includes(q) ||
      cat.name.en.toLowerCase().includes(q)
    );
  });

  return (
    <section data-testid="admin-categories-tab" className="space-y-4 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#111622] border border-slate-800 rounded-2xl p-4 min-w-0">
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-black text-white">
            {lang === 'fa'
              ? 'مدیریت دسته‌بندی‌ها و بخش‌های خودرو (همگام‌سازی زنده)'
              : lang === 'tr'
              ? 'Araç Bölümleri & Kategori Yönetimi (Canlı Senkronizasyon)'
              : 'Vehicle Sections & Categories CRUD (Live Storefront Sync)'}
          </h2>
          <p className="text-xs text-slate-400">
            {lang === 'fa'
              ? 'ثبت، ویرایش، مرتب‌سازی یا حذف دسته‌بندی‌ها با تولید خودکار تصویر استودیویی مشکی-طلایی (#0D0D0D / #F7C300)'
              : lang === 'tr'
              ? 'Otomatik koyu stüdyo siyah-altın görsel uyumuyla bölümleri ekleyin, düzenleyin, sıralayın veya silin'
              : 'Add, edit, reorder, or delete vehicle sections with automatic dark-studio black & gold WebP visuals'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-56 min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={lang === 'fa' ? 'جستجوی بخش یا دسته‌بندی...' : lang === 'tr' ? 'Kategori ara...' : 'Search sections...'}
              className="w-full rounded-xl bg-[#090C12] border border-slate-700 ps-8 pe-3 py-2 text-xs text-white focus:border-[#F7C300] focus:outline-none"
            />
          </div>
          <button
            type="button"
            data-testid="admin-add-category-btn"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl btn-3d-amber text-xs font-extrabold cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>
              {lang === 'fa'
                ? 'افزودن دسته‌بندی جدید'
                : lang === 'tr'
                ? 'Yeni Kategori Ekle'
                : 'Add Category'}
            </span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 min-w-0">
        {filteredCategories.map((cat) => (
          <div
            key={cat.id}
            data-testid={`admin-category-card-${cat.slug}`}
            className={`rounded-2xl bg-[#0D0D0D] border transition-colors overflow-hidden flex flex-col min-w-0 ${
              cat.isActive
                ? 'border-slate-800 hover:border-[#F7C300]/50'
                : 'border-amber-700/60 hover:border-amber-500/80'
            }`}
          >
            <div className="relative h-36 w-full bg-[#0D0D0D] border-b border-slate-800/80 overflow-hidden">
              <div className={`w-full h-full transition-opacity ${cat.isActive ? 'opacity-100' : 'opacity-45 grayscale-[35%]'}`}>
                <StudioCategoryVisual
                  imageWebp={cat.imagePath ?? cat.imageWebp}
                  accentIcon={cat.accentIcon}
                  alt={cat.name[lang]}
                />
              </div>
              <div className="absolute top-2.5 start-2.5 flex flex-wrap items-center gap-1.5 max-w-[85%]">
                <span dir="ltr" className="px-2 py-0.5 rounded bg-black/80 border border-[#F7C300]/40 text-[#F7C300] font-mono text-[10px] font-bold">
                  #{cat.sortOrder} · {cat.slug}
                </span>
                <span
                  data-testid={`admin-category-status-${cat.slug}`}
                  className={`px-2 py-0.5 rounded text-[10px] font-extrabold border ${
                    cat.isActive
                      ? 'bg-emerald-950/90 border-emerald-600/50 text-emerald-300'
                      : 'bg-amber-950/95 border-amber-500/60 text-amber-200'
                  }`}
                >
                  {cat.isActive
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
              <div className="absolute bottom-2 end-2 px-2 py-0.5 rounded bg-black/80 text-slate-200 text-[10px] font-bold">
                {cat.partsCount ?? 0} {lang === 'fa' ? 'قطعه' : lang === 'tr' ? 'parça' : 'parts'}
              </div>
            </div>

            <div className="p-4 flex-1 flex flex-col justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-white">{cat.name.fa}</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {cat.name.tr} · {cat.name.en}
                </p>
                {cat.description?.[lang] && (
                  <p className="text-[11px] text-slate-400/90 mt-1.5 line-clamp-2 leading-relaxed">
                    {cat.description[lang]}
                  </p>
                )}
                {!cat.isActive && (
                  <p className="mt-1.5 text-[10.5px] font-semibold text-amber-300/90">
                    {lang === 'fa'
                      ? 'این دسته‌بندی و تمام قطعات زیرمجموعه آن موقتاً در فروشگاه مخفی هستند.'
                      : lang === 'tr'
                      ? 'Bu kategori ve altındaki tüm parçalar mağazada geçici olarak gizlidir.'
                      : 'This category and all its child parts are temporarily hidden on the storefront.'}
                  </p>
                )}
              </div>

              {/* Primary Reversible Temporary Disable / Re-enable Toggle */}
              <button
                type="button"
                role="switch"
                aria-checked={cat.isActive}
                data-testid={`admin-category-toggle-${cat.slug}`}
                disabled={busyId === cat.id}
                onClick={() => handleToggleActive(cat)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-50 ${
                  cat.isActive
                    ? 'bg-[#151A25] hover:bg-amber-950/50 border-slate-700 hover:border-amber-500/60 text-slate-100'
                    : 'bg-emerald-950/60 hover:bg-emerald-900/70 border-emerald-600/60 text-emerald-200'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  {cat.isActive ? (
                    <EyeOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  ) : (
                    <Eye className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  )}
                  <span className="truncate">
                    {cat.isActive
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
                    cat.isActive ? 'bg-emerald-500 justify-end' : 'bg-slate-600 justify-start'
                  }`}
                >
                  <span className="w-4 h-4 rounded-full bg-white shadow" />
                </span>
              </button>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={busyId === cat.id}
                    onClick={() => handleReorder(cat, -1)}
                    aria-label="Move up"
                    className="p-1.5 rounded-lg bg-[#161B26] border border-slate-700 text-slate-200 hover:border-[#F7C300] cursor-pointer disabled:opacity-40"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busyId === cat.id}
                    onClick={() => handleReorder(cat, 1)}
                    aria-label="Move down"
                    className="p-1.5 rounded-lg bg-[#161B26] border border-slate-700 text-slate-200 hover:border-[#F7C300] cursor-pointer disabled:opacity-40"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(cat)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#F7C300]" />
                    <span>{lang === 'fa' ? 'ویرایش' : lang === 'tr' ? 'Düzenle' : 'Edit'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === cat.id}
                    onClick={() => openDeleteModal(cat)}
                    title={
                      lang === 'fa'
                        ? 'حذف دائمی (توصیه می‌شود از غیرفعال موقت استفاده کنید)'
                        : lang === 'tr'
                        ? 'Kalıcı sil (geçici gizleme önerilir)'
                        : 'Permanent delete (temporary disable recommended)'
                    }
                    aria-label={`Permanently delete ${cat.slug}`}
                    className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950/70 border border-slate-800 hover:border-rose-700/60 text-slate-400 hover:text-rose-300 transition-colors cursor-pointer disabled:opacity-40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Create / Edit Category Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="admin-category-modal"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="w-full max-w-xl rounded-2xl bg-[#111622] border border-[#F7C300]/45 p-5 space-y-4 shadow-2xl my-auto">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-black text-white">
                {editingId
                  ? lang === 'fa'
                    ? 'ویرایش دسته‌بندی'
                    : 'Edit Category'
                  : lang === 'fa'
                  ? 'ثبت دسته‌بندی جدید با ظاهر استودیویی'
                  : 'Create New Category'}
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
                    {lang === 'fa' ? 'نام فارسی دسته‌بندی *' : 'Persian Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={nameFa}
                    onChange={(e) => setNameFa(e.target.value)}
                    placeholder="برق و سنسور"
                    className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2 text-white focus:border-[#F7C300] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">
                    {lang === 'fa' ? 'نام انگلیسی *' : 'English Name *'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={nameEn}
                    onChange={(e) => {
                      setNameEn(e.target.value);
                      if (!editingId && !slug) {
                        setSlug(sanitizeCategorySlug(e.target.value));
                      }
                    }}
                    placeholder="Electrical & Sensors"
                    className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2 text-white focus:border-[#F7C300] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">
                    {lang === 'fa' ? 'نام ترکی استانبولی' : 'Turkish Name'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={nameTr}
                    onChange={(e) => setNameTr(e.target.value)}
                    placeholder="Elektrik ve Sensörler"
                    className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2 text-white focus:border-[#F7C300] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">
                    {lang === 'fa' ? 'شناسه یکتا (Slug انگلیسی)' : 'Category Slug (a-z, 0-9, -)'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="sensors-electrical"
                    className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2 font-mono text-white focus:border-[#F7C300] focus:outline-none"
                  />
                </div>
              </div>

              {/* Trilingual Descriptions */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">توضیح فارسی</label>
                  <textarea
                    rows={2}
                    value={descFa}
                    onChange={(e) => setDescFa(e.target.value)}
                    placeholder="توضیح کوتاه دسته‌بندی..."
                    className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-1.5 text-white focus:border-[#F7C300] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Türkçe Açıklama</label>
                  <textarea
                    rows={2}
                    dir="ltr"
                    value={descTr}
                    onChange={(e) => setDescTr(e.target.value)}
                    placeholder="Kısa kategori açıklaması..."
                    className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-1.5 text-white focus:border-[#F7C300] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">English Description</label>
                  <textarea
                    rows={2}
                    dir="ltr"
                    value={descEn}
                    onChange={(e) => setDescEn(e.target.value)}
                    placeholder="Short category description..."
                    className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-1.5 text-white focus:border-[#F7C300] focus:outline-none"
                  />
                </div>
              </div>

              {/* Cohesive Dark-Studio Visual Studio Preview + Selector + WebP Upload */}
              <div className="rounded-xl bg-[#090C12] border border-slate-800 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#F7C300] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'fa'
                        ? 'تصویر استودیویی کارت دسته‌بندی (مشکی مات + طلایی رنو)'
                        : 'Dark-Studio Category Visual (#0D0D0D + Gold Rim)'}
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
                  <div className="h-28 rounded-xl overflow-hidden border border-[#F7C300]/40 bg-[#0D0D0D]">
                    <StudioCategoryVisual
                      imageWebp={imageWebp}
                      accentIcon={accentIcon}
                      alt={nameFa || nameEn || 'Preview'}
                    />
                  </div>
                  <div className="sm:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {STUDIO_VISUAL_PRESETS.map((preset) => {
                      const active =
                        preset.imageWebp === imageWebp && preset.accentIcon === accentIcon;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setImageWebp(preset.imageWebp);
                            setAccentIcon(preset.accentIcon);
                          }}
                          className={`px-2 py-1.5 rounded-lg border text-[10px] font-bold text-start truncate cursor-pointer ${
                            active
                              ? 'border-[#F7C300] bg-[#F7C300]/15 text-[#F7C300]'
                              : 'border-slate-800 bg-[#111622] text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          {preset.label[lang]}
                        </button>
                      );
                    })}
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
                      ? 'ذخیره دسته‌بندی'
                      : 'Save Category'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FK-Safe Category Delete / Reassign Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="admin-category-delete-modal"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#111622] border border-rose-500/45 p-5 space-y-4 shadow-2xl my-auto">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-rose-300">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="text-sm font-black text-white">
                  {lang === 'fa'
                    ? 'حذف یا انتقال دسته‌بندی'
                    : lang === 'tr'
                    ? 'Kategoriyi Sil veya Taşı'
                    : 'Delete or Reassign Category'}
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
                  ? `دسته‌بندی انتخاب‌شده: «${deleteTarget.name.fa}» (${deleteTarget.slug})`
                  : lang === 'tr'
                  ? `Seçili kategori: "${deleteTarget.name.tr}" (${deleteTarget.slug})`
                  : `Selected section: "${deleteTarget.name.en}" (${deleteTarget.slug})`}
              </p>

              {(deleteTarget.partsCount ?? 0) > 0 ? (
                <div className="rounded-xl bg-[#090C12] border border-[#F7C300]/35 p-3 space-y-2.5">
                  <p className="text-[#F7C300] font-bold">
                    {lang === 'fa'
                      ? `تعداد ${deleteTarget.partsCount} قطعه به این دسته‌بندی متصل است.`
                      : lang === 'tr'
                      ? `Bu kategoriye bağlı ${deleteTarget.partsCount} yedek parça bulunuyor.`
                      : `${deleteTarget.partsCount} spare part(s) are currently linked to this section.`}
                  </p>
                  <label className="block text-[11px] text-slate-300 font-bold">
                    {lang === 'fa'
                      ? 'انتقال قطعات به دسته‌بندی مقصد و سپس حذف:'
                      : lang === 'tr'
                      ? 'Parçaları hedef kategoriye taşıyıp sil:'
                      : 'Reassign linked parts to another category before deleting:'}
                    <select
                      value={reassignTargetId}
                      onChange={(e) => setReassignTargetId(Number(e.target.value))}
                      className="mt-1.5 w-full rounded-lg bg-[#111622] border border-slate-700 px-2.5 py-2 text-xs text-white focus:border-[#F7C300] focus:outline-none"
                    >
                      {categories
                        .filter((c) => c.id !== deleteTarget.id)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name[lang]} ({c.slug})
                          </option>
                        ))}
                    </select>
                  </label>
                </div>
              ) : (
                <p className="text-slate-400">
                  {lang === 'fa'
                    ? 'هیچ قطعه‌ای به این دسته‌بندی متصل نیست و به‌صورت ایمن از MySQL حذف خواهد شد.'
                    : lang === 'tr'
                    ? 'Bu kategoriye bağlı parça yok; veritabanından güvenle silinecektir.'
                    : 'No spare parts reference this section. It can be safely deleted from MySQL.'}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 rounded-xl btn-3d-dark text-xs font-bold cursor-pointer"
              >
                {lang === 'fa' ? 'انصراف' : lang === 'tr' ? 'İptal' : 'Cancel'}
              </button>

              {(deleteTarget.partsCount ?? 0) > 0 ? (
                <>
                  <button
                    type="button"
                    disabled={busyId === deleteTarget.id}
                    onClick={() => confirmDelete('deactivate')}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    {lang === 'fa' ? 'غیرفعال‌سازی (مخفی)' : lang === 'tr' ? 'Pasifleştir' : 'Deactivate (Hide)'}
                  </button>
                  {reassignTargetId > 0 && (
                    <button
                      type="button"
                      disabled={busyId === deleteTarget.id}
                      onClick={() => confirmDelete('reassign')}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-extrabold text-white cursor-pointer disabled:opacity-50"
                    >
                      {lang === 'fa' ? 'انتقال قطعات و حذف' : lang === 'tr' ? 'Taşı ve Sil' : 'Reassign & Delete'}
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  disabled={busyId === deleteTarget.id}
                  onClick={() => confirmDelete('delete')}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-extrabold text-white cursor-pointer disabled:opacity-50"
                >
                  {lang === 'fa' ? 'تأیید حذف نهایی' : lang === 'tr' ? 'Kalıcı Olarak Sil' : 'Confirm Delete'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
