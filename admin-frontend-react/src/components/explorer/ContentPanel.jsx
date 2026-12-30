import React, { useCallback, useMemo } from "react";
import { useCatalogStore } from "../../stores/catalogStore";
import { getEffectiveHomepageIds } from "./ExplorerModals";
import {
  IconFolder, IconPackage, IconSpinner, IconEdit, IconSearch,
  IconStar, IconBanner, IconChevronRight,
} from "./ExplorerIcons";

const STATUS_META = {
  active: { label: "Active", dot: "#10B981", bg: "rgba(16, 185, 129, 0.14)", color: "#059669" },
  draft: { label: "Draft", dot: "#D97706", bg: "rgba(217, 119, 6, 0.15)", color: "#B45309" },
  archived: { label: "Archived", dot: "#6B7280", bg: "rgba(107, 114, 128, 0.16)", color: "#4B5563" },
};

const isTouchLayout = () => typeof window !== "undefined" && window.innerWidth < 1024;

function resolveProductImage(product) {
  if (product.primaryImage) return product.primaryImage;
  const assets = Array.isArray(product.productAssets) ? product.productAssets : [];
  const img = assets.find((a) => (!a.assetType || a.assetType === "image") && a.isPrimary)
    || assets.find((a) => !a.assetType || a.assetType === "image")
    || assets[0];
  return img?.url || product.image || null;
}

function resolveProductPricing(product) {
  const pricingArr = Array.isArray(product.pricing) ? product.pricing : [];
  const retailRow = pricingArr.find((r) => r.customerType === "retail") || pricingArr[0];
  const retail = product.retailPrice != null ? Number(product.retailPrice) : (retailRow?.price != null ? Number(retailRow.price) : (product.price != null ? Number(product.price) : null));
  const compareAt = product.compareAtPrice != null ? Number(product.compareAtPrice) : (retailRow?.compareAt != null ? Number(retailRow.compareAt) : null);
  const discountPct = retail != null && compareAt != null && compareAt > retail
    ? Math.round(((compareAt - retail) / compareAt) * 100)
    : 0;
  return { retail, compareAt, discountPct };
}

/**
 * Unified Brand-Grade Luxury Icon Pedestal — shared identically by Categories, Subcategories & Brands
 * so every entity showcases its uploaded PNG icon/logo inside a crisp elevated ivory-white frame.
 */
function LuxuryEntityPedestal({ imageUrl, icon, name, isBrand = false, size = "lg" }) {
  const initial = String(name || (isBrand ? "B" : "C")).trim().charAt(0).toUpperCase() || "B";
  return (
    <div className={`entity-pedestal entity-pedestal-${size}${isBrand ? " is-brand" : ""}`}>
      {imageUrl ? (
        <img src={imageUrl} alt={name || ""} loading="lazy" />
      ) : icon ? (
        <span className="entity-pedestal-emoji" role="img" aria-label={name || ""}>{icon}</span>
      ) : isBrand ? (
        <span className="entity-pedestal-monogram">{initial}</span>
      ) : (
        <IconFolder size={size === "sm" ? 20 : 34} color="#9A742A" open={false} />
      )}
    </div>
  );
}

function FolderCard({ node, isOnHomepage, onToggleHomepage, onEdit, onOpen, onContextMenu, viewMode }) {
  const { selectedIds, selectItem } = useCatalogStore();
  const isSelected = selectedIds.has("cat_" + node.id);

  const dndProps = {
    draggable: true,
    onDragStart: (e) => {
      e.dataTransfer.setData("categoryId", node.id);
      e.dataTransfer.setData("type", "category");
    },
    onDragOver: (e) => { e.preventDefault(); e.currentTarget.classList.add("drag-over"); },
    onDragLeave: (e) => { e.currentTarget.classList.remove("drag-over"); },
    onDrop: (e) => {
      e.preventDefault();
      e.currentTarget.classList.remove("drag-over");
      const type = e.dataTransfer.getData("type");
      const srcId = e.dataTransfer.getData(type === "product" ? "productId" : "categoryId");
      if (srcId && srcId !== node.id) {
        window.dispatchEvent(new CustomEvent("explorer:drop", { detail: { type, srcId, targetCategoryId: node.id } }));
      }
    },
  };

  const clickProps = {
    onClick: (e) => {
      e.stopPropagation();
      if (isTouchLayout()) { onOpen(node.id); return; }
      selectItem("cat_" + node.id, e.ctrlKey || e.metaKey);
    },
    onDoubleClick: () => onOpen(node.id),
    onContextMenu: (e) => { e.preventDefault(); onContextMenu(e, { type: "category", node }); },
  };

  if (viewMode === "list" || viewMode === "details") {
    return (
      <div
        className={`explorer-item folder-list-row${isSelected ? " selected" : ""}`}
        {...clickProps}
        {...dndProps}
        title={`${node.nameEn} — double-click to open`}
      >
        <LuxuryEntityPedestal imageUrl={node.imageUrl} icon={node.icon} name={node.nameEn} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm truncate text-crm-text-bright">{node.nameEn}</span>
            {node.nameBn && node.nameBn !== node.nameEn && (
              <span className="text-xs font-medium truncate text-crm-text-dim hidden sm:inline">· {node.nameBn}</span>
            )}
          </div>
          <div className="flex items-center gap-2 mt-0.5 text-[11px] font-semibold text-crm-text-dim">
            {node.childCount > 0 && <span>{node.childCount} subfolders</span>}
            <span>{node.productCount ?? 0} products</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className={`folder-hp-pill${isOnHomepage ? " is-on" : ""}`}
            onClick={() => onToggleHomepage?.(node)}
          >
            <IconStar size={11} color={isOnHomepage ? "#9A742A" : "currentColor"} filled={isOnHomepage} />
            <span>{isOnHomepage ? "Home" : "Hidden"}</span>
          </button>
          <button type="button" className="folder-edit-pill" onClick={() => onEdit?.(node)}>
            <IconEdit size={11} />
            <span>Edit</span>
          </button>
          <button type="button" className="folder-open-pill" onClick={() => onOpen(node.id)} title="Open folder">
            <IconChevronRight size={13} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`explorer-item folder-card${isSelected ? " selected" : ""}${isOnHomepage ? " is-featured-home" : ""}`}
      {...clickProps}
      {...dndProps}
      title={`${node.nameEn} — tap/double-click to open`}
    >
      {/* Top Quick Controls: Homepage Visibility Pill + Edit Button */}
      <div className="folder-card-top-actions" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className={`folder-hp-pill${isOnHomepage ? " is-on" : ""}`}
          onClick={() => onToggleHomepage?.(node)}
          title={isOnHomepage ? "Shown on Homepage Featured Category — click to remove" : "Hidden from Homepage — click to show"}
        >
          <IconStar size={11} color={isOnHomepage ? "#9A742A" : "currentColor"} filled={isOnHomepage} />
          <span>{isOnHomepage ? "Home" : "Hidden"}</span>
        </button>
        <button
          type="button"
          className="folder-edit-pill"
          onClick={() => onEdit?.(node)}
          title="Edit Name (EN/BN), Icon & Homepage visibility"
        >
          <IconEdit size={11} />
          <span>Edit</span>
        </button>
      </div>

      {/* Unified Brand-Grade Luxury Icon Showcase Stage */}
      <div className="entity-card-stage">
        <LuxuryEntityPedestal imageUrl={node.imageUrl} icon={node.icon} name={node.nameEn} size="lg" />
      </div>

      <div className="folder-card-body">
        <div className="item-name" title={node.nameEn}>{node.nameEn}</div>
        {node.nameBn && node.nameBn !== node.nameEn && (
          <div className="item-name-bn" title={node.nameBn}>{node.nameBn}</div>
        )}
        <div className="folder-card-pills">
          {node.childCount > 0 && (
            <span className="meta-chip is-gold">{node.childCount} sub</span>
          )}
          <span className={`meta-chip${node.productCount > 0 ? " is-plum" : ""}`}>
            {node.productCount > 0 ? `${node.productCount} items` : "Empty"}
          </span>
        </div>
      </div>
    </div>
  );
}

function BrandCard({ brand, categoryId, onOpenBrand, onContextMenu, viewMode }) {
  const handleClick = (e) => {
    e.stopPropagation();
    onOpenBrand(brand.id, categoryId);
  };

  if (viewMode === "list" || viewMode === "details") {
    return (
      <div
        className="explorer-item folder-list-row brand-list-row"
        onClick={handleClick}
        onContextMenu={(e) => { e.preventDefault(); onContextMenu(e, { type: "brand", node: brand }); }}
        title={`${brand.nameEn} — filter products by brand`}
      >
        <LuxuryEntityPedestal imageUrl={brand.logoUrl} name={brand.nameEn} isBrand size="sm" />
        <div className="min-w-0 flex-1">
          <div className="font-bold text-sm truncate text-crm-text-bright">{brand.nameEn}</div>
          <div className="text-[11px] font-semibold text-crm-text-dim">{brand.productCount ?? 0} products</div>
        </div>
        <span className="brand-tag-pill">Brand</span>
      </div>
    );
  }

  return (
    <div
      className="explorer-item folder-card brand-card"
      onClick={handleClick}
      onContextMenu={(e) => { e.preventDefault(); onContextMenu(e, { type: "brand", node: brand }); }}
      title={`${brand.nameEn} — click to view brand products`}
    >
      <div className="folder-card-top-actions">
        <span className="brand-tag-pill">Brand</span>
        <span className="meta-chip is-plum">{brand.productCount ?? 0} items</span>
      </div>

      <div className="entity-card-stage">
        <LuxuryEntityPedestal imageUrl={brand.logoUrl} name={brand.nameEn} isBrand size="lg" />
      </div>

      <div className="folder-card-body">
        <div className="item-name" title={brand.nameEn}>{brand.nameEn}</div>
        <div className="item-name-bn">Tap to filter catalog</div>
      </div>
    </div>
  );
}

function ProductCard({ product, onOpen, onContextMenu, viewMode }) {
  const { selectedIds, selectItem } = useCatalogStore();
  const isSelected = selectedIds.has("prod_" + product.id);
  const status = STATUS_META[product.status] || STATUS_META.archived;
  const thumb = resolveProductImage(product);
  const { retail, compareAt, discountPct } = resolveProductPricing(product);
  const stockNum = Number(product.stock ?? 0);

  const dragHandlers = {
    draggable: true,
    onDragStart: (e) => {
      e.dataTransfer.setData("productId", product.id);
      e.dataTransfer.setData("type", "product");
    },
  };

  const selectHandlers = {
    onClick: (e) => {
      e.stopPropagation();
      if (isTouchLayout()) { onOpen(product.id); return; }
      selectItem("prod_" + product.id, e.ctrlKey || e.metaKey);
    },
    onDoubleClick: () => onOpen(product.id),
    onContextMenu: (e) => { e.preventDefault(); onContextMenu(e, { type: "product", node: product }); },
  };

  if (viewMode === "details" || viewMode === "list") {
    return (
      <div
        className={`explorer-item product-row${isSelected ? " selected" : ""}`}
        {...selectHandlers}
        {...dragHandlers}
      >
        <div className="row-thumb">
          {thumb
            ? <img src={thumb} alt={product.titleEn} loading="lazy" />
            : <IconPackage size={15} color="var(--crm-text-muted)" />}
        </div>
        <div className="min-w-0">
          <div className="row-name">{product.titleEn}</div>
          {product.brand && <div className="text-[11px] font-semibold text-crm-text-dim truncate">{product.brand}</div>}
        </div>
        <div className="row-sku">{product.sku || "—"}</div>
        <div className="row-status">
          <span className="status-dot" style={{ background: status.dot }} />
          {status.label}
        </div>
        <div className="row-stock" style={{ color: stockNum <= 0 ? "var(--crm-danger)" : stockNum <= 5 ? "var(--crm-warning)" : undefined }}>
          {stockNum}
        </div>
        <div className="row-price">
          {retail != null ? (
            <span className="inline-flex items-center gap-1.5">
              <strong style={{ color: "var(--crm-primary)" }}>৳{retail}</strong>
              {compareAt != null && compareAt > retail && (
                <span className="line-through text-[11px] opacity-60">৳{compareAt}</span>
              )}
            </span>
          ) : "—"}
        </div>
        <div className="row-actions">
          <button
            type="button"
            className="row-action-btn"
            onClick={(e) => { e.stopPropagation(); onOpen(product.id); }}
            title="Inspect & Edit Product"
          >
            <IconEdit size={13} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`explorer-item product-card${isSelected ? " selected" : ""}`}
      {...selectHandlers}
      {...dragHandlers}
      title={`${product.titleEn} — tap/double-click to inspect & edit`}
    >
      <div className="item-thumb">
        {thumb
          ? <img src={thumb} alt={product.titleEn} loading="lazy" />
          : <div className="item-thumb-placeholder"><IconPackage size={30} color="var(--crm-text-muted)" /></div>}

        <span className="item-status-badge" style={{ background: status.bg, color: status.color }}>
          <span className="status-dot" style={{ background: status.dot }} />
          {status.label}
        </span>

        {discountPct > 0 && (
          <span className="item-discount-badge">-{discountPct}%</span>
        )}

        {product.isFeatured && (
          <span className="item-featured-badge" title="Featured Product">
            <IconStar size={12} color="#F59E0B" filled />
          </span>
        )}

        <button
          type="button"
          className="product-quick-edit-btn"
          onClick={(e) => { e.stopPropagation(); onOpen(product.id); }}
          title="Quick Inspect / Edit"
        >
          <IconEdit size={12} />
          <span>Edit</span>
        </button>
      </div>

      <div className="product-card-body">
        {product.brand && (
          <div className="product-brand-kicker">{product.brand}</div>
        )}
        <div className="product-card-title" title={product.titleEn}>{product.titleEn}</div>
        {product.sku && <div className="product-sku-line">{product.sku}</div>}
        <div className="product-card-footer">
          <div className="product-price-wrap">
            {retail != null ? (
              <>
                <span className="product-price-now">৳{retail}</span>
                {compareAt != null && compareAt > retail && (
                  <span className="product-price-was">৳{compareAt}</span>
                )}
              </>
            ) : (
              <span className="product-price-now">—</span>
            )}
          </div>
          <span className={`product-stock-pill${stockNum <= 0 ? " is-out" : stockNum <= 5 ? " is-low" : ""}`}>
            {stockNum > 0 ? `${stockNum} left` : "Out"}
          </span>
        </div>
      </div>
    </div>
  );
}

function GroupLabel({ label, count, accent = "plum" }) {
  return (
    <div className="content-group-label">
      <span className={`group-accent-bar is-${accent}`} />
      <span>{label}</span>
      {count != null && <span className="group-count">{count}</span>}
    </div>
  );
}

function DetailsHeader() {
  return (
    <div className="content-details-header">
      <span />
      <span>Product</span>
      <span>SKU</span>
      <span>Status</span>
      <span>Stock</span>
      <span>Price</span>
      <span />
    </div>
  );
}

function findNodeInTree(nodes, id) {
  for (const n of nodes || []) {
    if (n.id === id) return n;
    if (n.children?.length) {
      const hit = findNodeInTree(n.children, id);
      if (hit) return hit;
    }
  }
  return null;
}

export default function ContentPanel({ onOpenCategory, onOpenProduct, onContextMenu, onToggleHomepage, onEditCategory }) {
  const {
    folderContents, loadingContents, viewMode, searchResults, clearSelection,
    selectedBrandId, selectedBrandCategoryId, clearBrandSelection, categoryBrands,
    selectBrand, currentCategoryId, tree, homepageCategoryIds, homepageConfigured, openModal,
  } = useCatalogStore();

  const homepageSet = useMemo(
    () => getEffectiveHomepageIds(tree, homepageCategoryIds, homepageConfigured),
    [tree, homepageCategoryIds, homepageConfigured],
  );

  const currentNode = useMemo(
    () => (currentCategoryId ? findNodeInTree(tree, currentCategoryId) : null),
    [tree, currentCategoryId],
  );

  const activeBrand = selectedBrandId && selectedBrandCategoryId
    ? (categoryBrands[selectedBrandCategoryId] ?? []).find((b) => b.id === selectedBrandId)
      || (folderContents?.brands ?? []).find((b) => b.id === selectedBrandId)
    : null;

  const handleBgClick = useCallback(() => clearSelection(), [clearSelection]);

  if (loadingContents) {
    return (
      <div className="content-panel custom-scrollbar" onClick={handleBgClick}>
        <div className="content-loading">
          <IconSpinner size={20} color="var(--crm-primary)" />
          <span>Loading catalog…</span>
        </div>
      </div>
    );
  }

  if (searchResults) {
    const { categories = [], products = [] } = searchResults;
    const hasResults = categories.length > 0 || products.length > 0;
    return (
      <div className="content-panel custom-scrollbar" onClick={handleBgClick}>
        <div className="content-inner">
          <div className="content-section-title">
            <IconSearch size={15} color="var(--crm-primary)" />
            <span>Search Results</span>
            <span className="group-count">{categories.length + products.length}</span>
          </div>
          {!hasResults && (
            <div className="empty-state">
              <div className="empty-state-icon"><IconSearch size={42} color="var(--crm-text-muted)" /></div>
              <div className="empty-state-title">No matching items found</div>
              <div className="empty-state-desc">Try searching by English name, Bangla, Banglish, brand, or SKU</div>
            </div>
          )}
          {categories.length > 0 && (
            <>
              <GroupLabel label="Categories & Subcategories" count={categories.length} accent="gold" />
              <div className={viewMode === "grid" ? "content-grid" : "content-list"}>
                {categories.map((cat) => (
                  <FolderCard
                    key={cat.id}
                    node={cat}
                    isOnHomepage={homepageSet.has(cat.id)}
                    onToggleHomepage={onToggleHomepage}
                    onEdit={onEditCategory}
                    onOpen={onOpenCategory}
                    onContextMenu={onContextMenu}
                    viewMode={viewMode}
                  />
                ))}
              </div>
            </>
          )}
          {products.length > 0 && (
            <>
              <GroupLabel label="Products" count={products.length} accent="plum" />
              {(viewMode === "details" || viewMode === "list") && <DetailsHeader />}
              <div className={viewMode === "grid" ? "content-grid product-grid" : "content-list"}>
                {products.map((p) => (
                  <ProductCard key={p.id} product={p} onOpen={onOpenProduct} onContextMenu={onContextMenu} viewMode={viewMode} />
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  if (!folderContents && !selectedBrandId) {
    return (
      <div className="content-panel custom-scrollbar content-empty-panel" onClick={handleBgClick}>
        <div className="empty-state">
          <div className="empty-state-icon"><IconFolder size={48} color="var(--crm-text-muted)" /></div>
          <div className="empty-state-title">Select a folder</div>
          <div className="empty-state-desc">Choose a category from the tree to explore its subfolders, brands, and products</div>
        </div>
      </div>
    );
  }

  const { subfolders = [], products = [], brands = [] } = folderContents ?? { subfolders: [], products: [], brands: [] };
  const isCurrentOnHomepage = currentNode ? homepageSet.has(currentNode.id) : false;

  return (
    <div className="content-panel custom-scrollbar" onClick={handleBgClick}>
      <div className="content-inner">
        {/* Luxury Context Banner when inside a Category / Subcategory */}
        {currentNode && (
          <div className="explorer-context-hero" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3.5 min-w-0">
              <LuxuryEntityPedestal
                imageUrl={currentNode.imageUrl}
                icon={currentNode.icon}
                name={currentNode.nameEn}
                size="md"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base sm:text-lg font-extrabold text-crm-text-bright truncate">
                    {currentNode.nameEn}
                  </h2>
                  {currentNode.nameBn && currentNode.nameBn !== currentNode.nameEn && (
                    <span className="text-xs font-semibold text-crm-text-dim truncate">
                      {currentNode.nameBn}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  {subfolders.length > 0 && (
                    <span className="meta-chip is-gold">{subfolders.length} subfolders</span>
                  )}
                  <span className="meta-chip is-plum">{products.length} products here</span>
                  {brands.length > 0 && (
                    <span className="meta-chip">{brands.length} brands</span>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                className={`folder-hp-pill is-lg${isCurrentOnHomepage ? " is-on" : ""}`}
                onClick={() => onToggleHomepage?.(currentNode)}
              >
                <IconStar size={12} color={isCurrentOnHomepage ? "#9A742A" : "currentColor"} filled={isCurrentOnHomepage} />
                <span>{isCurrentOnHomepage ? "On Homepage" : "Add to Homepage"}</span>
              </button>
              <button
                type="button"
                className="folder-edit-pill is-lg"
                onClick={() => onEditCategory?.(currentNode)}
              >
                <IconEdit size={12} />
                <span>Edit</span>
              </button>
              <button
                type="button"
                className="folder-banner-pill"
                onClick={() => openModal("manageBanners", { type: "category", node: currentNode })}
              >
                <IconBanner size={12} />
                <span>Banners</span>
              </button>
            </div>
          </div>
        )}

        {/* Active Brand Filter Pill */}
        {activeBrand && (
          <div className="active-brand-banner" onClick={(e) => e.stopPropagation()}>
            <LuxuryEntityPedestal imageUrl={activeBrand.logoUrl} name={activeBrand.nameEn} isBrand size="sm" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-extrabold uppercase tracking-wider text-crm-primary">Filtered by Brand</div>
              <div className="text-sm font-bold text-crm-text-bright truncate">
                {activeBrand.nameEn} <span className="font-semibold text-crm-text-dim">({activeBrand.productCount ?? products.length} products)</span>
              </div>
            </div>
            <button
              type="button"
              onClick={clearBrandSelection}
              className="active-brand-clear-btn"
            >
              ✕ Clear Filter
            </button>
          </div>
        )}

        {subfolders.length === 0 && products.length === 0 && brands.length === 0 && (
          <div className="empty-state">
            <div className="empty-state-icon"><IconFolder size={48} color="#C9A86A" open /></div>
            <div className="empty-state-title">This folder is empty</div>
            <div className="empty-state-desc">Create a subcategory folder or add a new product using the actions above</div>
          </div>
        )}

        {subfolders.length > 0 && (
          <>
            <GroupLabel
              label={currentCategoryId ? "Subcategories" : "Primary Categories"}
              count={subfolders.length}
              accent="gold"
            />
            <div className={viewMode === "grid" ? "content-grid" : "content-list"}>
              {subfolders.map((node) => (
                <FolderCard
                  key={node.id}
                  node={node}
                  isOnHomepage={homepageSet.has(node.id)}
                  onToggleHomepage={onToggleHomepage}
                  onEdit={onEditCategory}
                  onOpen={onOpenCategory}
                  onContextMenu={onContextMenu}
                  viewMode={viewMode}
                />
              ))}
            </div>
          </>
        )}

        {brands.length > 0 && (
          <>
            <GroupLabel label="Brands in This Category" count={brands.length} accent="brand" />
            <div className={viewMode === "grid" ? "content-grid" : "content-list"}>
              {brands.map((brand) => (
                <BrandCard
                  key={brand.id}
                  brand={brand}
                  categoryId={selectedBrandCategoryId || currentCategoryId}
                  onOpenBrand={(brandId, categoryId) => {
                    const targetCategoryId = categoryId || selectedBrandCategoryId;
                    if (!targetCategoryId) return;
                    selectBrand(brandId, targetCategoryId);
                  }}
                  onContextMenu={onContextMenu}
                  viewMode={viewMode}
                />
              ))}
            </div>
          </>
        )}

        {products.length > 0 && (
          <>
            <GroupLabel label="Products" count={products.length} accent="plum" />
            {(viewMode === "details" || viewMode === "list") && <DetailsHeader />}
            <div className={viewMode === "grid" ? "content-grid product-grid" : "content-list"}>
              {products.map((p) => (
                <ProductCard key={p.id} product={p} onOpen={onOpenProduct} onContextMenu={onContextMenu} viewMode={viewMode} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
