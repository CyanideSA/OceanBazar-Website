import React, { useCallback, useEffect, memo, useMemo } from "react";
import { useCatalogStore } from "../../stores/catalogStore";
import { adminApi } from "../../lib/api";
import { getEffectiveHomepageIds } from "./ExplorerModals";
import {
  IconFolder, IconHome, IconChevronRight, IconChevronDown, IconSpinner, IconStar,
} from "./ExplorerIcons";

function TreeEntityIcon({ imageUrl, icon, fallbackLabel, isActive, isBrand = false }) {
  if (imageUrl) {
    return (
      <span className={`tree-entity-tile${isActive ? " is-active" : ""}`}>
        <img src={imageUrl} alt={fallbackLabel || ""} />
      </span>
    );
  }
  if (icon) {
    return (
      <span className={`tree-entity-tile tree-entity-emoji${isActive ? " is-active" : ""}`} role="img" aria-label={fallbackLabel || ""}>
        {icon}
      </span>
    );
  }
  if (isBrand) {
    const initial = String(fallbackLabel || "B").trim().charAt(0).toUpperCase() || "B";
    return (
      <span className={`tree-entity-tile tree-entity-initial${isActive ? " is-active" : ""}`}>
        {initial}
      </span>
    );
  }
  return (
    <span className={`tree-entity-tile${isActive ? " is-active" : ""}`}>
      <IconFolder size={13} color={isActive ? "#830283" : "#9A742A"} open={isActive} />
    </span>
  );
}

const BrandRow = memo(function BrandRow({ brand, categoryId, level }) {
  const { selectedBrandId, selectedBrandCategoryId, selectBrand } = useCatalogStore();
  const isActive = selectedBrandId === brand.id && selectedBrandCategoryId === categoryId;
  return (
    <div
      className={`tree-node tree-brand-node${isActive ? " active" : ""}`}
      style={{ paddingLeft: `${8 + (level + 1) * 14}px` }}
      title={`${brand.nameEn} (${brand.productCount ?? 0} products)`}
      onClick={(e) => { e.stopPropagation(); selectBrand(brand.id, categoryId); }}
    >
      <span className="tree-node-arrow-placeholder" />
      <TreeEntityIcon imageUrl={brand.logoUrl} fallbackLabel={brand.nameEn} isActive={isActive} isBrand />
      <span className="tree-node-label">{brand.nameEn}</span>
      {brand.productCount > 0 && (
        <span className="tree-node-badge">{brand.productCount}</span>
      )}
    </div>
  );
});

const TreeNode = memo(function TreeNode({ node, onNavigate, onContextMenu, homepageSet, level = 0 }) {
  const {
    expandedIds, currentCategoryId, selectedBrandId, toggleExpanded,
    categoryBrands, loadingBrands, setCategoryBrands, setLoadingBrands,
  } = useCatalogStore();
  const isExpanded = expandedIds.has(node.id);
  const isActive = currentCategoryId === node.id && !selectedBrandId;
  const hasChildren = node.children && node.children.length > 0;
  const isOnHomepage = homepageSet.has(node.id);

  useEffect(() => {
    if (isExpanded && node.isLeaf && !(node.id in categoryBrands) && !loadingBrands.has(node.id)) {
      setLoadingBrands(node.id, true);
      adminApi.brandsInCategory(node.id)
        .then((brands) => setCategoryBrands(node.id, brands ?? []))
        .catch(() => setCategoryBrands(node.id, []));
    }
  }, [isExpanded, node.isLeaf, node.id, categoryBrands, loadingBrands, setCategoryBrands, setLoadingBrands]);

  const brands = (node.isLeaf && isExpanded) ? (categoryBrands[node.id] ?? null) : null;
  const loadingNodeBrands = loadingBrands.has(node.id);

  const handleClick = useCallback((e) => {
    e.stopPropagation();
    onNavigate(node.id);
  }, [node.id, onNavigate]);

  const handleArrow = useCallback((e) => {
    e.stopPropagation();
    toggleExpanded(node.id);
  }, [node.id, toggleExpanded]);

  const handleDragOver = useCallback((e) => {
    e.preventDefault();
    e.currentTarget.classList.add("drag-over");
  }, []);

  const handleDragLeave = useCallback((e) => {
    e.currentTarget.classList.remove("drag-over");
  }, []);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    e.currentTarget.classList.remove("drag-over");
    const type = e.dataTransfer.getData("type");
    const srcId = e.dataTransfer.getData(type === "product" ? "productId" : "categoryId");
    if (srcId && srcId !== node.id) {
      window.dispatchEvent(new CustomEvent("explorer:drop", {
        detail: { type, srcId, targetCategoryId: node.id },
      }));
    }
  }, [node.id]);

  const canExpand = hasChildren || node.isLeaf;

  return (
    <div className="tree-node-wrap">
      <div
        className={`tree-node${isActive ? " active" : ""}${level === 0 ? " is-root-cat" : " is-sub-cat"}`}
        style={{ paddingLeft: `${8 + level * 14}px` }}
        onClick={handleClick}
        onContextMenu={(e) => { e.preventDefault(); onContextMenu(e, { type: "category", node }); }}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData("categoryId", node.id);
          e.dataTransfer.setData("type", "category");
        }}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        title={`${node.nameEn}${node.nameBn && node.nameBn !== node.nameEn ? ` · ${node.nameBn}` : ""}`}
      >
        {canExpand ? (
          <button
            type="button"
            className="tree-node-arrow-btn"
            onClick={handleArrow}
            tabIndex={-1}
            aria-label={isExpanded ? "Collapse" : "Expand"}
          >
            {isExpanded
              ? <IconChevronDown size={11} color="currentColor" />
              : <IconChevronRight size={11} color="currentColor" />}
          </button>
        ) : (
          <span className="tree-node-arrow-placeholder" />
        )}

        <TreeEntityIcon
          imageUrl={node.imageUrl}
          icon={node.icon}
          fallbackLabel={node.nameEn}
          isActive={isActive}
        />

        <span className="tree-node-label">{node.nameEn}</span>

        {isOnHomepage && (
          <span className="tree-hp-star" title="Featured on Storefront Homepage">
            <IconStar size={10} color={isActive ? "#FDE68A" : "#C9A86A"} filled />
          </span>
        )}

        {node.productCount > 0 && (
          <span className="tree-node-badge">{node.productCount}</span>
        )}
      </div>

      {isExpanded && (
        <div className="tree-children">
          {hasChildren && node.children.map((child) => (
            <TreeNode
              key={child.id}
              node={child}
              onNavigate={onNavigate}
              onContextMenu={onContextMenu}
              homepageSet={homepageSet}
              level={level + 1}
            />
          ))}
          {node.isLeaf && (
            loadingNodeBrands
              ? <div className="tree-node tree-loading-row" style={{ paddingLeft: `${8 + (level + 1) * 14}px` }}>
                  <IconSpinner size={11} color="var(--crm-text-muted)" /> Loading brands…
                </div>
              : brands && brands.length > 0
                ? brands.map((b) => (
                    <BrandRow key={b.id} brand={b} categoryId={node.id} level={level} />
                  ))
                : null
          )}
        </div>
      )}
    </div>
  );
});

export default function FolderTreePanel({ onContextMenu, style }) {
  const {
    tree, loadingTree, currentCategoryId, selectedBrandId,
    setCurrentCategoryId, setExpanded, homepageCategoryIds, homepageConfigured,
  } = useCatalogStore();

  const homepageSet = useMemo(
    () => getEffectiveHomepageIds(tree, homepageCategoryIds, homepageConfigured),
    [tree, homepageCategoryIds, homepageConfigured],
  );

  const totalFolders = useMemo(() => {
    let count = 0;
    const walk = (nodes) => {
      for (const n of nodes || []) {
        count += 1;
        if (n.children?.length) walk(n.children);
      }
    };
    walk(tree);
    return count;
  }, [tree]);

  const handleNavigate = useCallback((id) => {
    setCurrentCategoryId(id);
    setExpanded(id, true);
  }, [setCurrentCategoryId, setExpanded]);

  return (
    <div className="folder-tree-panel custom-scrollbar" style={style}>
      <div className="tree-panel-header">
        <div className="flex items-center gap-2">
          <span className="tree-panel-dot" />
          <span className="tree-panel-title">Catalog Tree</span>
        </div>
        <span className="tree-panel-count">{totalFolders}</span>
      </div>

      <div className="tree-scroll">
        <div
          className={`tree-root-item${currentCategoryId === null && !selectedBrandId ? " active" : ""}`}
          onClick={() => setCurrentCategoryId(null)}
          onContextMenu={(e) => { e.preventDefault(); onContextMenu(e, null); }}
        >
          <span className={`tree-entity-tile${currentCategoryId === null && !selectedBrandId ? " is-active" : ""}`}>
            <IconHome size={13} color={currentCategoryId === null && !selectedBrandId ? "#830283" : "#4B004B"} />
          </span>
          <span className="tree-root-item-label">All Categories</span>
          <span className="tree-node-badge">{tree.length}</span>
        </div>

        {loadingTree ? (
          <div className="tree-loading">
            <IconSpinner size={14} color="var(--crm-primary)" />
            Loading catalog…
          </div>
        ) : (
          tree.map((node) => (
            <TreeNode
              key={node.id}
              node={node}
              onNavigate={handleNavigate}
              onContextMenu={onContextMenu}
              homepageSet={homepageSet}
            />
          ))
        )}
      </div>
    </div>
  );
}
