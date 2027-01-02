import React, { useRef, useState, useCallback, useMemo } from "react";
import { useCatalogStore } from "../../stores/catalogStore";
import { adminApi } from "../../lib/api";
import { getEffectiveHomepageIds } from "./ExplorerModals";
import {
  IconHome, IconChevronRight, IconFolder, IconPackage, IconSearch,
  IconGrid, IconList, IconDetails, IconRefresh, IconPlus, IconClose,
  IconSpinner, IconPreview, IconBulkUpload, IconStar,
} from "./ExplorerIcons";

function CrumbIcon({ crumb, isLast }) {
  if (crumb?.imageUrl) {
    return (
      <span className="crumb-icon-tile">
        <img src={crumb.imageUrl} alt={crumb.nameEn || ""} />
      </span>
    );
  }
  if (crumb?.icon) {
    return <span className="crumb-icon-tile text-[11px]">{crumb.icon}</span>;
  }
  return <IconFolder size={13} color="currentColor" open={isLast} />;
}

export default function ExplorerToolbar({ onRefresh, showPreview, onTogglePreview, onOpenMobileTree }) {
  const {
    breadcrumb, currentCategoryId, setCurrentCategoryId,
    viewMode, setViewMode,
    searchQuery, setSearchQuery, setSearchResults, clearSearch,
    openModal, tree, homepageCategoryIds, homepageConfigured,
  } = useCatalogStore();

  const [searching, setSearching] = useState(false);
  const searchRef = useRef(null);
  const searchTimer = useRef(null);

  const homepageCount = getEffectiveHomepageIds(tree, homepageCategoryIds, homepageConfigured).size;

  const catalogStats = useMemo(() => {
    let folders = 0;
    let totalProducts = 0;
    const walk = (nodes, depth) => {
      for (const n of nodes || []) {
        folders += 1;
        if (depth === 0) totalProducts += Number(n.productCount || 0);
        if (n.children?.length) walk(n.children, depth + 1);
      }
    };
    walk(tree, 0);
    return { folders, totalProducts };
  }, [tree]);

  const handleSearch = useCallback((e) => {
    const q = e.target.value;
    setSearchQuery(q);
    if (!q.trim()) { clearSearch(); return; }
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(async () => {
      setSearching(true);
      try {
        const results = await adminApi.catalogSearch(q.trim());
        setSearchResults(results);
      } catch { /* ignore */ }
      finally { setSearching(false); }
    }, 280);
  }, [setSearchQuery, clearSearch, setSearchResults]);

  const handleBreadcrumbClick = useCallback((id) => {
    setCurrentCategoryId(id);
    clearSearch();
  }, [setCurrentCategoryId, clearSearch]);

  const clearSearchInput = useCallback(() => {
    setSearchQuery("");
    clearSearch();
    searchRef.current?.focus();
  }, [setSearchQuery, clearSearch]);

  return (
    <div className="explorer-toolbar">
      {/* ─── Row 1: Luxury Command Header + Icon Breadcrumbs + View Controls ─── */}
      <div className="explorer-toolbar-top">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {onOpenMobileTree && (
            <button
              type="button"
              className="toolbar-btn lg:hidden"
              onClick={onOpenMobileTree}
              title="Browse Category Tree"
              style={{ minHeight: 38, padding: "0 12px", borderRadius: 10 }}
            >
              <IconFolder size={15} color="#9A742A" />
              <span>Folders</span>
            </button>
          )}

          <div className="toolbar-breadcrumb">
            <span
              className={`crumb${currentCategoryId === null ? " crumb-active" : ""}`}
              onClick={() => handleBreadcrumbClick(null)}
              title="All Categories"
            >
              <span className="crumb-icon-tile">
                <IconHome size={11} color="#4B004B" />
              </span>
              <span>All Catalog</span>
            </span>
            {breadcrumb.map((crumb, i) => (
              <React.Fragment key={crumb.id}>
                <span className="crumb-sep">
                  <IconChevronRight size={10} color="var(--crm-text-muted)" />
                </span>
                <span
                  className={`crumb${i === breadcrumb.length - 1 ? " crumb-active" : ""}`}
                  onClick={() => handleBreadcrumbClick(crumb.id)}
                  title={crumb.nameEn}
                >
                  <CrumbIcon crumb={crumb} isLast={i === breadcrumb.length - 1} />
                  <span className="truncate max-w-[130px] sm:max-w-[200px]">{crumb.nameEn}</span>
                </span>
              </React.Fragment>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Executive KPI summary pills (desktop) */}
          <div className="hidden xl:flex items-center gap-1.5 mr-1">
            <span className="explorer-kpi-pill">
              <strong>{catalogStats.folders}</strong> Folders
            </span>
            <span className="explorer-kpi-pill is-plum">
              <strong>{catalogStats.totalProducts}</strong> Items
            </span>
          </div>

          <button
            type="button"
            className="toolbar-btn toolbar-btn-icon"
            onClick={onRefresh}
            title="Refresh (F5)"
          >
            <IconRefresh size={15} color="currentColor" />
          </button>

          <button
            type="button"
            className={`toolbar-btn toolbar-btn-icon hidden sm:inline-flex${showPreview ? " view-btn active" : ""}`}
            onClick={onTogglePreview}
            title="Toggle Live Storefront Preview"
          >
            <IconPreview size={15} color="currentColor" />
          </button>

          <div className="toolbar-view-toggle hidden sm:flex">
            <button
              type="button"
              className={`view-btn${viewMode === "grid" ? " active" : ""}`}
              onClick={() => setViewMode("grid")}
              title="Luxury Grid View"
            >
              <IconGrid size={14} />
            </button>
            <button
              type="button"
              className={`view-btn${viewMode === "list" ? " active" : ""}`}
              onClick={() => setViewMode("list")}
              title="Compact List View"
            >
              <IconList size={14} />
            </button>
            <button
              type="button"
              className={`view-btn${viewMode === "details" ? " active" : ""}`}
              onClick={() => setViewMode("details")}
              title="Table Details View"
            >
              <IconDetails size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* ─── Row 2: High-Conversion Primary CTAs + Homepage Manager + Smart Search ─── */}
      <div className="explorer-toolbar-bottom">
        <div className="toolbar-primary-actions">
          <button
            type="button"
            className="explorer-cta-folder"
            onClick={() => openModal("createCategory", { parentId: currentCategoryId })}
            title="Create New Folder / Subcategory"
          >
            <IconFolder size={17} color="#9A742A" />
            <IconPlus size={13} color="currentColor" />
            <span>{currentCategoryId ? "New Subfolder" : "New Folder"}</span>
          </button>

          <button
            type="button"
            className="explorer-cta-product"
            onClick={() => openModal("createProduct", { categoryId: currentCategoryId })}
            title="Add New Product"
          >
            <IconPackage size={17} color="#FFFFFF" />
            <IconPlus size={13} color="#FFFFFF" />
            <span>New Product</span>
          </button>

          <button
            type="button"
            className="explorer-cta-homepage"
            onClick={() => openModal("homepageCategories", {})}
            title="Curate Storefront Homepage Featured Categories"
          >
            <IconStar size={14} color="#C9A86A" filled />
            <span>Homepage</span>
            <span className="explorer-cta-badge">{homepageCount}</span>
          </button>

          <button
            type="button"
            className="toolbar-btn toolbar-btn-icon hidden md:inline-flex"
            onClick={() => openModal("bulkUpload", {})}
            title="Bulk Upload CSV/JSON"
            style={{ minHeight: 44, padding: "0 13px", borderRadius: 12 }}
          >
            <IconBulkUpload size={15} color="currentColor" />
          </button>
        </div>

        <div className="toolbar-search">
          <span className="search-icon-wrap">
            <IconSearch size={15} />
          </span>
          <input
            ref={searchRef}
            type="text"
            placeholder="Search categories, brands, products or Banglish…"
            value={searchQuery}
            onChange={handleSearch}
            className="search-input"
          />
          {searching && (
            <span className="search-spinner-wrap">
              <IconSpinner size={14} color="var(--crm-primary)" />
            </span>
          )}
          {searchQuery && !searching && (
            <button type="button" className="search-clear" onClick={clearSearchInput} title="Clear search (Esc)">
              <IconClose size={11} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
