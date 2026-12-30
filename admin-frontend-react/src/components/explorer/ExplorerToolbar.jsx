import React, { useRef, useState, useCallback } from "react";
import { useCatalogStore } from "../../stores/catalogStore";
import { adminApi } from "../../lib/api";
import { getEffectiveHomepageIds } from "./ExplorerModals";
import {
  IconHome, IconChevronRight, IconFolder, IconPackage, IconSearch,
  IconGrid, IconList, IconDetails, IconRefresh, IconPlus, IconClose,
  IconSpinner, IconPreview, IconBulkUpload, IconStar,
} from "./ExplorerIcons";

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
      {/* ─── Row 1: Mobile Folders Drawer Toggle + Breadcrumb + Quick Actions ─── */}
      <div className="explorer-toolbar-top">
        {onOpenMobileTree && (
          <button
            type="button"
            className="toolbar-btn lg:hidden"
            onClick={onOpenMobileTree}
            title="Browse Folder Tree"
            style={{ minHeight: 38, padding: "0 12px", borderRadius: 10 }}
          >
            <IconFolder size={15} color="var(--crm-warning)" />
            <span>Folders</span>
          </button>
        )}

        <div className="toolbar-breadcrumb">
          <span
            className={`crumb${currentCategoryId === null ? " crumb-active" : ""}`}
            onClick={() => handleBreadcrumbClick(null)}
            title="All Categories"
          >
            <IconHome size={13} color="currentColor" />
            All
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
                <IconFolder size={13} color="currentColor" open={i === breadcrumb.length - 1} />
                <span className="truncate max-w-[120px] sm:max-w-[180px]">{crumb.nameEn}</span>
              </span>
            </React.Fragment>
          ))}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            className="toolbar-btn toolbar-btn-icon"
            onClick={onRefresh}
            title="Refresh (F5)"
          >
            <IconRefresh size={15} color="currentColor" />
          </button>

          <button
            className={`toolbar-btn toolbar-btn-icon hidden sm:inline-flex${showPreview ? " view-btn active" : ""}`}
            onClick={onTogglePreview}
            title="Toggle Storefront Preview"
            style={showPreview ? { background: "var(--crm-primary)", border: "1px solid var(--crm-primary-hover)", color: "#fff" } : {}}
          >
            <IconPreview size={15} color="currentColor" />
          </button>

          <div className="toolbar-view-toggle hidden sm:flex">
            <button
              className={`view-btn${viewMode === "grid" ? " active" : ""}`}
              onClick={() => setViewMode("grid")}
              title="Grid view"
            >
              <IconGrid size={14} />
            </button>
            <button
              className={`view-btn${viewMode === "list" ? " active" : ""}`}
              onClick={() => setViewMode("list")}
              title="List view"
            >
              <IconList size={14} />
            </button>
            <button
              className={`view-btn${viewMode === "details" ? " active" : ""}`}
              onClick={() => setViewMode("details")}
              title="Details view"
            >
              <IconDetails size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* ─── Row 2: Prominent New Folder & New Product CTA Buttons + Homepage Featured + Search ─── */}
      <div className="explorer-toolbar-bottom">
        <div className="toolbar-primary-actions">
          <button
            type="button"
            className="explorer-cta-folder"
            onClick={() => openModal("createCategory", { parentId: currentCategoryId })}
            title="Create New Folder / Category (Ctrl+Shift+N)"
          >
            <IconFolder size={17} color="#9A742A" />
            <IconPlus size={13} color="currentColor" />
            <span>{currentCategoryId ? "New Subfolder" : "New Folder"}</span>
          </button>

          <button
            type="button"
            className="explorer-cta-product"
            onClick={() => openModal("createProduct", { categoryId: currentCategoryId })}
            title="Add New Product (Ctrl+N)"
          >
            <IconPackage size={17} color="#FFFFFF" />
            <IconPlus size={13} color="#FFFFFF" />
            <span>New Product</span>
          </button>

          <button
            type="button"
            className="explorer-cta-homepage"
            onClick={() => openModal("homepageCategories", {})}
            title="Select which categories & subcategories appear on Storefront Homepage Featured Category section"
          >
            <IconStar size={15} color="#9A742A" filled />
            <span>Homepage ({homepageCount})</span>
          </button>

          <button
            type="button"
            className="toolbar-btn toolbar-btn-icon hidden md:inline-flex"
            onClick={() => openModal("bulkUpload", {})}
            title="Bulk Upload CSV/JSON"
            style={{ minHeight: 42, padding: "0 12px", borderRadius: 12 }}
          >
            <IconBulkUpload size={15} color="currentColor" />
          </button>
        </div>

        <div className="toolbar-search">
          <span className="search-icon-wrap">
            <IconSearch size={14} />
          </span>
          <input
            ref={searchRef}
            type="text"
            placeholder="Search categories or products…"
            value={searchQuery}
            onChange={handleSearch}
            className="search-input"
          />
          {searching && (
            <span className="search-spinner-wrap">
              <IconSpinner size={14} color="var(--crm-text-muted)" />
            </span>
          )}
          {searchQuery && !searching && (
            <button className="search-clear" onClick={clearSearchInput} title="Clear search (Esc)">
              <IconClose size={11} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
