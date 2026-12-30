import React, { useCallback } from "react";
import { useCatalogStore } from "../../stores/catalogStore";
import { getEffectiveHomepageIds } from "./ExplorerModals";
import {
  IconFolder, IconPackage, IconSpinner, IconEdit, IconSearch,
  IconStar,
} from "./ExplorerIcons";

const STATUS_COLOR = { active: "var(--crm-success)", draft: "var(--crm-warning)", archived: "var(--crm-text-dim)" };

const isTouchLayout = () => typeof window !== "undefined" && window.innerWidth < 1024;

function FolderCard({ node, isOnHomepage, onToggleHomepage, onEdit, onOpen, onContextMenu }) {
  const { selectedIds, selectItem } = useCatalogStore();
  const isSelected = selectedIds.has("cat_" + node.id);

  return (
    <div
      className={`explorer-item folder-card${isSelected ? " selected" : ""}`}
      onClick={(e) => {
        e.stopPropagation();
        if (isTouchLayout()) {
          onOpen(node.id);
          return;
        }
        selectItem("cat_" + node.id, e.ctrlKey || e.metaKey);
      }}
      onDoubleClick={() => onOpen(node.id)}
      onContextMenu={(e) => { e.preventDefault(); onContextMenu(e, { type: "category", node }); }}
      draggable
      onDragStart={(e) => { e.dataTransfer.setData("categoryId", node.id); e.dataTransfer.setData("type", "category"); }}
      onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add("drag-over"); }}
      onDragLeave={(e) => { e.currentTarget.classList.remove("drag-over"); }}
      onDrop={(e) => {
        e.preventDefault();
        e.currentTarget.classList.remove("drag-over");
        const type = e.dataTransfer.getData("type");
        const srcId = e.dataTransfer.getData(type === "product" ? "productId" : "categoryId");
        if (srcId && srcId !== node.id) {
          window.dispatchEvent(new CustomEvent("explorer:drop", { detail: { type, srcId, targetCategoryId: node.id } }));
        }
      }}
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

      <div className="item-icon-wrap">
        {node.imageUrl ? (
          <img
            src={node.imageUrl}
            alt={node.nameEn}
            style={{ width: 44, height: 44, objectFit: "contain", borderRadius: 10, background: "#FAF8F4", padding: 4, border: "1px solid var(--crm-border)" }}
          />
        ) : node.icon ? (
          <span style={{ fontSize: 30, lineHeight: 1 }} role="img" aria-label={node.nameEn}>{node.icon}</span>
        ) : (
          <IconFolder size={38} color="var(--crm-warning)" open={false} />
        )}
      </div>
      <div className="item-name" title={node.nameEn}>{node.nameEn}</div>
      {node.nameBn && node.nameBn !== node.nameEn && (
        <div className="item-name-bn" title={node.nameBn}>{node.nameBn}</div>
      )}
      <div className="item-meta">
        {node.childCount > 0 && <span>{node.childCount} folders</span>}
        {node.productCount > 0 && <span>{node.productCount} products</span>}
        {!node.childCount && !node.productCount && <span>Empty</span>}
      </div>
    </div>
  );
}

function BrandCard({ brand, categoryId, onOpenBrand, onContextMenu }) {
  return (
    <div
      className="explorer-item folder-card"
      onClick={(e) => {
        e.stopPropagation();
        if (isTouchLayout()) onOpenBrand(brand.id, categoryId);
      }}
      onDoubleClick={() => onOpenBrand(brand.id, categoryId)}
      onContextMenu={(e) => { e.preventDefault(); onContextMenu(e, { type: "brand", node: brand }); }}
      title={`${brand.nameEn} — open brand products`}
    >
      <div className="item-icon-wrap">
        {brand.logoUrl
          ? <img src={brand.logoUrl} alt={brand.nameEn} style={{ width: 42, height: 42, objectFit: "contain", borderRadius: 10, background: "#fff", padding: 4, border: "1px solid var(--crm-border)" }} />
          : <IconFolder size={36} color="var(--crm-text-dim)" open={false} />}
      </div>
      <div className="item-name" title={brand.nameEn}>{brand.nameEn}</div>
      <div className="item-meta">
        <span>{brand.productCount ?? 0} products</span>
      </div>
    </div>
  );
}

function ProductCard({ product, onOpen, onContextMenu, viewMode }) {
  const { selectedIds, selectItem } = useCatalogStore();
  const isSelected = selectedIds.has("prod_" + product.id);
  const statusColor = STATUS_COLOR[product.status] || "var(--crm-text-dim)";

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
      if (isTouchLayout()) {
        onOpen(product.id);
        return;
      }
      selectItem("prod_" + product.id, e.ctrlKey || e.metaKey);
    },
    onDoubleClick: () => onOpen(product.id),
    onContextMenu: (e) => { e.preventDefault(); onContextMenu(e, { type: "product", node: product }); },
  };

  if (viewMode === "details") {
    return (
      <div
        className={`explorer-item product-row${isSelected ? " selected" : ""}`}
        {...selectHandlers}
        {...dragHandlers}
      >
        <div className="row-thumb">
          {product.primaryImage
            ? <img src={product.primaryImage} alt={product.titleEn} />
            : <IconPackage size={14} color="var(--crm-text-muted)" />}
        </div>
        <div className="row-name">{product.titleEn}</div>
        <div className="row-sku">{product.sku || "—"}</div>
        <div className="row-status">
          <span className="status-dot" style={{ background: statusColor }} />
          {product.status}
        </div>
        <div className="row-stock">{product.stock ?? "—"}</div>
        <div className="row-price">{product.retailPrice != null ? `৳${product.retailPrice}` : "—"}</div>
        <div className="row-actions">
          <button
            className="row-action-btn"
            onClick={(e) => { e.stopPropagation(); onOpen(product.id); }}
            title="Open"
          >
            <IconEdit size={12} />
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
      title={`${product.titleEn} — tap/double-click to edit`}
    >
      <div className="item-thumb">
        {product.primaryImage
          ? <img src={product.primaryImage} alt={product.titleEn} />
          : <div className="item-thumb-placeholder"><IconPackage size={28} color="var(--crm-text-muted)" /></div>}
        <span
          className="item-status-badge"
          style={{ background: statusColor === "var(--crm-success)" ? "var(--crm-success-dim)" : statusColor === "var(--crm-warning)" ? "var(--crm-warning-dim)" : "var(--crm-bg-card)", color: statusColor }}
        >
          {product.status}
        </span>
        {product.isFeatured && (
          <span className="item-featured-badge">
            <IconStar size={12} color="#f0a500" filled />
          </span>
        )}
      </div>
      <div className="item-name" title={product.titleEn}>{product.titleEn}</div>
      <div className="item-meta">
        {product.retailPrice != null && <span style={{ color: "var(--crm-success)", fontWeight: 700 }}>৳{product.retailPrice}</span>}
        <span>Stock: {product.stock ?? 0}</span>
      </div>
    </div>
  );
}

function GroupLabel({ label, count }) {
  return (
    <div className="content-group-label">
      {label}
      {count != null && <span className="group-count">{count}</span>}
    </div>
  );
}

function DetailsHeader() {
  return (
    <div className="content-details-header">
      <span />
      <span>Name</span>
      <span>SKU</span>
      <span>Status</span>
      <span>Stock</span>
      <span>Price</span>
      <span />
    </div>
  );
}

export default function ContentPanel({ onOpenCategory, onOpenProduct, onContextMenu, onToggleHomepage, onEditCategory }) {
  const {
    folderContents, loadingContents, viewMode, searchResults, clearSelection,
    selectedBrandId, selectedBrandCategoryId, clearBrandSelection, categoryBrands,
    selectBrand, currentCategoryId, tree, homepageCategoryIds, homepageConfigured,
  } = useCatalogStore();

  const homepageSet = getEffectiveHomepageIds(tree, homepageCategoryIds, homepageConfigured);

  const activeBrand = selectedBrandId && selectedBrandCategoryId
    ? (categoryBrands[selectedBrandCategoryId] ?? []).find((b) => b.id === selectedBrandId)
    : null;

  const handleBgClick = useCallback(() => clearSelection(), [clearSelection]);

  if (loadingContents) {
    return (
      <div className="content-panel custom-scrollbar" onClick={handleBgClick}>
        <div className="content-loading">
          <IconSpinner size={16} color="var(--crm-text-muted)" />
          Loading…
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
            <IconSearch size={14} color="var(--crm-text-dim)" />
            Search Results
          </div>
          {!hasResults && (
            <div className="empty-state">
              <div className="empty-state-icon"><IconSearch size={40} color="var(--crm-text-muted)" /></div>
              <div className="empty-state-title">No results found</div>
              <div className="empty-state-desc">Try a different search term</div>
            </div>
          )}
          {categories.length > 0 && (
            <>
              <GroupLabel label="Folders" count={categories.length} />
              <div className="content-grid">
                {categories.map((cat) => (
                  <FolderCard
                    key={cat.id}
                    node={cat}
                    isOnHomepage={homepageSet.has(cat.id)}
                    onToggleHomepage={onToggleHomepage}
                    onEdit={onEditCategory}
                    onOpen={onOpenCategory}
                    onContextMenu={onContextMenu}
                  />
                ))}
              </div>
            </>
          )}
          {products.length > 0 && (
            <>
              <GroupLabel label="Products" count={products.length} />
              {viewMode === "details" && <DetailsHeader />}
              <div className={viewMode === "details" ? "content-list" : "content-grid"}>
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
          <div className="empty-state-desc">Choose a category from the left panel to explore its contents</div>
        </div>
      </div>
    );
  }

  const { subfolders = [], products = [], brands = [] } = folderContents ?? { subfolders: [], products: [], brands: [] };

  return (
    <div className="content-panel custom-scrollbar" onClick={handleBgClick}>
      <div className="content-inner">
        {activeBrand && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", marginBottom: 10, background: "var(--crm-primary-dim)", borderRadius: 10, border: "1px solid var(--crm-border-strong)", fontSize: 12 }}>
            <span style={{ color: "var(--crm-primary)", fontWeight: 700 }}>Brand: {activeBrand.nameEn}</span>
            <span style={{ color: "var(--crm-text-dim)" }}>({activeBrand.productCount} products)</span>
            <button
              onClick={(e) => { e.stopPropagation(); clearBrandSelection(); }}
              style={{ marginLeft: "auto", color: "var(--crm-primary)", fontWeight: 700, fontSize: 12, background: "none", border: "none", cursor: "pointer" }}
            >✕ Clear filter</button>
          </div>
        )}
        {subfolders.length === 0 && products.length === 0 && brands.length === 0 && (
          <div className="empty-state">
            <div className="empty-state-icon"><IconFolder size={44} color="var(--crm-text-muted)" open /></div>
            <div className="empty-state-title">This folder is empty</div>
            <div className="empty-state-desc">Use the New Folder or New Product buttons above to add items here</div>
          </div>
        )}

        {subfolders.length > 0 && (
          <>
            {products.length > 0 && <GroupLabel label="Subfolders" count={subfolders.length} />}
            <div className="content-grid">
              {subfolders.map((node) => (
                <FolderCard
                  key={node.id}
                  node={node}
                  isOnHomepage={homepageSet.has(node.id)}
                  onToggleHomepage={onToggleHomepage}
                  onEdit={onEditCategory}
                  onOpen={onOpenCategory}
                  onContextMenu={onContextMenu}
                />
              ))}
            </div>
          </>
        )}

        {brands.length > 0 && (
          <>
            <GroupLabel label="Brands" count={brands.length} />
            <div className="content-grid">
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
                />
              ))}
            </div>
          </>
        )}

        {products.length > 0 && (
          <>
            {(subfolders.length > 0 || brands.length > 0) && <GroupLabel label="Products" count={products.length} />}
            {viewMode === "details" && <DetailsHeader />}
            <div className={viewMode === "details" ? "content-list" : "content-grid"}>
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
