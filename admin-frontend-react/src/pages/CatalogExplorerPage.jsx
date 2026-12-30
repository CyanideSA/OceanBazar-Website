import React, { useCallback, useEffect, useRef, useState } from "react";
import { adminApi } from "../lib/api";
import { useToast } from "../components/ToastProvider";
import { useCatalogStore } from "../stores/catalogStore";
import FolderTreePanel from "../components/explorer/FolderTreePanel";
import ExplorerToolbar from "../components/explorer/ExplorerToolbar";
import ContentPanel from "../components/explorer/ContentPanel";
import ProductDetailPanel from "../components/explorer/ProductDetailPanel";
import StorefrontPreviewPanel from "../components/explorer/StorefrontPreviewPanel";
import ExplorerContextMenu from "../components/explorer/ExplorerContextMenu";
import {
  CreateCategoryModal,
  EditCategoryModal,
  HomepageCategoriesModal,
  DeleteConfirmModal,
  MoveToModal,
  BulkUploadModal,
  BannerManagerModal,
  getEffectiveHomepageIds,
} from "../components/explorer/ExplorerModals";
import AddProductWizard from "../components/products/AddProductWizard";
import "../components/explorer/explorer.css";

const TREE_MIN_WIDTH = 180;
const TREE_MAX_WIDTH = 400;
const TREE_DEFAULT_WIDTH = 250;

export default function CatalogExplorerPage() {
  const toast = useToast();
  const {
    tree,
    currentCategoryId,
    setCurrentCategoryId,
    setTree,
    setLoadingTree,
    setFolderContents,
    setLoadingContents,
    setBreadcrumb,
    openProductId,
    openProduct,
    closeProduct,
    modal,
    openModal,
    closeModal,
    setExpanded,
    clearSearch,
    selectedBrandId,
    selectedBrandCategoryId,
    homepageCategoryIds,
    homepageConfigured,
    setHomepageCategories,
  } = useCatalogStore();

  const [contextMenu, setContextMenu] = useState(null);
  const [showPreview, setShowPreview] = useState(false);
  const [mobileTreeOpen, setMobileTreeOpen] = useState(false);

  // ─── Resizable tree panel ────────────────────────────────────────────────
  const [treeWidth, setTreeWidth] = useState(TREE_DEFAULT_WIDTH);
  const resizingRef = useRef(false);
  const resizeStartX = useRef(0);
  const resizeStartW = useRef(0);

  const handleResizeMouseDown = useCallback((e) => {
    resizingRef.current = true;
    resizeStartX.current = e.clientX;
    resizeStartW.current = treeWidth;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    const handleMove = (ev) => {
      if (!resizingRef.current) return;
      const delta = ev.clientX - resizeStartX.current;
      const newW = Math.max(TREE_MIN_WIDTH, Math.min(TREE_MAX_WIDTH, resizeStartW.current + delta));
      setTreeWidth(newW);
    };
    const handleUp = () => {
      resizingRef.current = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      document.removeEventListener("mousemove", handleMove);
      document.removeEventListener("mouseup", handleUp);
    };
    document.addEventListener("mousemove", handleMove);
    document.addEventListener("mouseup", handleUp);
  }, [treeWidth]);

  // ─── Load tree & Homepage Featured Category selection ───────────────────
  const loadTree = useCallback(async () => {
    setLoadingTree(true);
    try {
      const [result, hp] = await Promise.all([
        adminApi.categoryTree(),
        adminApi.homepageCategories().catch(() => ({ categoryIds: null, configured: false })),
      ]);
      const nodes = Array.isArray(result) ? result : (result?.tree ?? []);
      setTree(nodes);
      setHomepageCategories(
        Array.isArray(hp?.categoryIds) ? hp.categoryIds : null,
        Boolean(hp?.configured),
      );
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.response?.data?.message || "Failed to load category tree");
    } finally {
      setLoadingTree(false);
    }
  }, [setLoadingTree, setTree, setHomepageCategories, toast]);

  // ─── Load folder contents ────────────────────────────────────────────────
  const loadContents = useCallback(async () => {
    setLoadingContents(true);
    try {
      if (selectedBrandId && selectedBrandCategoryId) {
        const [data, crumbs] = await Promise.all([
          adminApi.productsByBrandInCategory(selectedBrandCategoryId, selectedBrandId),
          adminApi.categoryBreadcrumb(selectedBrandCategoryId),
        ]);
        setFolderContents({ subfolders: [], products: data.products ?? [], brands: [] });
        setBreadcrumb(crumbs);
        crumbs.forEach((c) => setExpanded(c.id, true));
      } else if (currentCategoryId === null) {
        const contents = await adminApi.rootContents();
        setFolderContents(contents);
        setBreadcrumb([]);
      } else {
        const [contents, crumbs] = await Promise.all([
          adminApi.folderContents(currentCategoryId),
          adminApi.categoryBreadcrumb(currentCategoryId),
        ]);
        const subfolders = contents?.subfolders ?? [];
        const hasProducts = (contents?.products?.length ?? 0) > 0;
        if (subfolders.length === 0 && hasProducts) {
          const brands = await adminApi.brandsInCategory(currentCategoryId);
          setFolderContents({
            ...contents,
            products: contents?.products ?? [],
            brands,
          });
        } else {
          setFolderContents(contents);
        }
        setBreadcrumb(crumbs);
        crumbs.forEach((c) => setExpanded(c.id, true));
      }
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.response?.data?.message || "Failed to load folder contents");
    } finally {
      setLoadingContents(false);
    }
  }, [currentCategoryId, selectedBrandId, selectedBrandCategoryId, setFolderContents, setBreadcrumb, setLoadingContents, setExpanded, toast]);

  useEffect(() => { loadTree(); }, [loadTree]);
  useEffect(() => { loadContents(); }, [loadContents]);

  // ─── 1-Click Toggle Homepage Featured Visibility ────────────────────────
  const handleToggleHomepageCategory = useCallback(async (node) => {
    if (!node?.id) return;
    const currentSet = getEffectiveHomepageIds(tree, homepageCategoryIds, homepageConfigured);
    const willShow = !currentSet.has(node.id);
    if (willShow) currentSet.add(node.id);
    else currentSet.delete(node.id);
    const nextIds = [...currentSet];
    setHomepageCategories(nextIds, true);
    try {
      await adminApi.setHomepageCategories({ categoryIds: nextIds });
      toast.success(
        willShow
          ? `"${node.nameEn}" added to Storefront Homepage Featured Category`
          : `"${node.nameEn}" removed from Storefront Homepage Featured Category`,
      );
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to update homepage categories");
      loadTree();
    }
  }, [tree, homepageCategoryIds, homepageConfigured, setHomepageCategories, toast, loadTree]);

  // ─── Drag-drop cross-panel ───────────────────────────────────────────────
  useEffect(() => {
    const handleDrop = async (e) => {
      const { type, srcId, targetCategoryId } = e.detail;
      try {
        if (type === "product") await adminApi.moveProduct(srcId, targetCategoryId);
        else await adminApi.moveCategory(srcId, { newParentId: targetCategoryId });
        await Promise.all([loadTree(), loadContents()]);
      } catch (err) {
        toast.error(err?.response?.data?.error || err?.response?.data?.message || "Move failed");
      }
    };
    window.addEventListener("explorer:drop", handleDrop);
    return () => window.removeEventListener("explorer:drop", handleDrop);
  }, [loadTree, loadContents, toast]);

  // ─── Keyboard shortcuts ──────────────────────────────────────────────────
  useEffect(() => {
    const handleKey = (e) => {
      const tag = document.activeElement?.tagName;
      const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

      if (e.key === "F5") { e.preventDefault(); loadTree(); loadContents(); return; }

      if ((e.ctrlKey || e.metaKey) && e.key === "f") {
        e.preventDefault();
        document.querySelector(".search-input")?.focus();
        return;
      }

      if (inInput) return;

      if (e.key === "F2") {
        const { selectedIds, folderContents } = useCatalogStore.getState();
        const id = [...selectedIds][0];
        if (!id) return;
        if (id.startsWith("cat_")) {
          const node = folderContents?.subfolders?.find((c) => "cat_" + c.id === id);
          if (node) openModal("rename", { type: "category", node });
        }
      }

      if (e.key === "Delete") {
        const { selectedIds, folderContents } = useCatalogStore.getState();
        const id = [...selectedIds][0];
        if (!id) return;
        if (id.startsWith("cat_")) {
          const node = folderContents?.subfolders?.find((c) => "cat_" + c.id === id);
          if (node) openModal("delete", { type: "category", node });
        } else if (id.startsWith("prod_")) {
          const node = folderContents?.products?.find((p) => "prod_" + p.id === id);
          if (node) openModal("delete", { type: "product", node });
        }
      }

      if (e.key === "Escape") {
        setContextMenu(null);
        setMobileTreeOpen(false);
        closeProduct();
        clearSearch();
      }

      if (e.key === "Enter") {
        const { selectedIds, folderContents } = useCatalogStore.getState();
        const id = [...selectedIds][0];
        if (!id) return;
        if (id.startsWith("prod_")) {
          const node = folderContents?.products?.find((p) => "prod_" + p.id === id);
          if (node) openProduct(node.id);
        }
        if (id.startsWith("cat_")) {
          const node = folderContents?.subfolders?.find((c) => "cat_" + c.id === id);
          if (node) { setCurrentCategoryId(node.id); setExpanded(node.id, true); }
        }
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [openModal, closeProduct, clearSearch, loadTree, loadContents, openProduct, setCurrentCategoryId, setExpanded]);

  // ─── Context menu ─────────────────────────────────────────────────────────
  const handleContextMenu = useCallback((e, target) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, target });
  }, []);

  const handleContextAction = useCallback((action, target) => {
    switch (action) {
      case "createCategory":
        openModal("createCategory", { parentId: target?.node?.id || currentCategoryId });
        break;
      case "createProduct":
        openModal("createProduct", { categoryId: target?.node?.id || currentCategoryId });
        break;
      case "rename":
        openModal("rename", target);
        break;
      case "toggleHomepage":
        if (target?.type === "category" && target?.node) {
          void handleToggleHomepageCategory(target.node);
        }
        break;
      case "delete":
        openModal("delete", target);
        break;
      case "moveTo":
        openModal("moveTo", target);
        break;
      case "manageBanners":
        openModal("manageBanners", target);
        break;
      case "open":
        if (target?.type === "product") openProduct(target.node.id);
        break;
      case "duplicate":
        if (target?.type === "product") {
          adminApi.duplicateProduct(target.node.id)
            .then(() => {
              toast.success("Product duplicated as draft");
              loadTree();
              loadContents();
            })
            .catch((err) => {
              toast.error(err?.response?.data?.error || err?.response?.data?.message || "Failed to duplicate product");
            });
        }
        break;
      default: break;
    }
  }, [openModal, currentCategoryId, openProduct, loadTree, loadContents, toast, handleToggleHomepageCategory]);

  // ─── Navigation ──────────────────────────────────────────────────────────
  const handleOpenCategory = useCallback((id) => {
    setCurrentCategoryId(id);
    setExpanded(id, true);
    setMobileTreeOpen(false);
    closeProduct();
    clearSearch();
  }, [setCurrentCategoryId, setExpanded, closeProduct, clearSearch]);

  const handleOpenProduct = useCallback((id) => {
    openProduct(id);
  }, [openProduct]);

  const handleEditCategory = useCallback((node) => {
    openModal("rename", { type: "category", node });
  }, [openModal]);

  const handleRefresh = useCallback(() => {
    loadTree();
    loadContents();
  }, [loadTree, loadContents]);

  const handleModalSuccess = useCallback(() => {
    loadTree();
    loadContents();
  }, [loadTree, loadContents]);

  const ctxTargetIsOnHomepage = contextMenu?.target?.type === "category"
    ? getEffectiveHomepageIds(tree, homepageCategoryIds, homepageConfigured).has(contextMenu.target.node?.id)
    : false;

  return (
    <div className="catalog-explorer">
      <ExplorerToolbar
        onRefresh={handleRefresh}
        showPreview={showPreview}
        onTogglePreview={() => setShowPreview((v) => !v)}
        onOpenMobileTree={() => setMobileTreeOpen(true)}
      />

      <div className="explorer-body">
        {/* ── Desktop Resizable tree panel ── */}
        <div className="hidden lg:flex h-full shrink-0">
          <FolderTreePanel
            onContextMenu={handleContextMenu}
            style={{ width: treeWidth, minWidth: treeWidth, maxWidth: treeWidth }}
          />
          <div
            className="resize-handle"
            onMouseDown={handleResizeMouseDown}
            title="Drag to resize"
          />
        </div>

        {/* ── Mobile Slide-Over Folder Tree Drawer ── */}
        {mobileTreeOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex" onClick={() => setMobileTreeOpen(false)}>
            <div className="absolute inset-0 bg-black/50 backdrop-blur-xs" />
            <div
              className="relative z-10 w-[82vw] max-w-[310px] h-full bg-crm-bg-alt shadow-2xl flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-crm-border">
                <span className="font-bold text-sm text-crm-text-bright">Category Folders</span>
                <button
                  type="button"
                  onClick={() => setMobileTreeOpen(false)}
                  className="px-2.5 py-1 rounded-lg bg-crm-bg-hover text-xs font-bold text-crm-primary"
                >
                  Done
                </button>
              </div>
              <div className="flex-1 overflow-y-auto" onClick={() => setMobileTreeOpen(false)}>
                <FolderTreePanel onContextMenu={handleContextMenu} style={{ width: "100%", borderRight: "none" }} />
              </div>
            </div>
          </div>
        )}

        {/* ── Content area ── */}
        <ContentPanel
          onOpenCategory={handleOpenCategory}
          onOpenProduct={handleOpenProduct}
          onContextMenu={handleContextMenu}
          onToggleHomepage={handleToggleHomepageCategory}
          onEditCategory={handleEditCategory}
        />

        {/* ── Product detail panel (full-screen sheet on phone) ── */}
        {openProductId && (
          <ProductDetailPanel
            onClose={closeProduct}
            onProductUpdated={handleRefresh}
          />
        )}

        {/* ── Storefront preview panel ── */}
        {showPreview && (
          <StorefrontPreviewPanel onClose={() => setShowPreview(false)} />
        )}
      </div>

      {/* ── Context menu ── */}
      {contextMenu && (
        <ExplorerContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          target={contextMenu.target}
          isOnHomepage={ctxTargetIsOnHomepage}
          onClose={() => setContextMenu(null)}
          onAction={handleContextAction}
        />
      )}

      {/* ── Modals ── */}
      {modal?.type === "createCategory" && (
        <CreateCategoryModal data={modal.data} onClose={closeModal} onSuccess={handleModalSuccess} />
      )}
      <AddProductWizard
        open={modal?.type === "createProduct"}
        onClose={closeModal}
        onSuccess={handleModalSuccess}
        defaultCategoryId={modal?.data?.categoryId}
      />
      {modal?.type === "rename" && (
        <EditCategoryModal data={modal.data} onClose={closeModal} onSuccess={handleModalSuccess} />
      )}
      {modal?.type === "homepageCategories" && (
        <HomepageCategoriesModal onClose={closeModal} onSuccess={handleModalSuccess} />
      )}
      {modal?.type === "delete" && (
        <DeleteConfirmModal data={modal.data} onClose={closeModal} onSuccess={handleModalSuccess} />
      )}
      {modal?.type === "moveTo" && (
        <MoveToModal data={modal.data} onClose={closeModal} onSuccess={handleModalSuccess} />
      )}
      {modal?.type === "bulkUpload" && (
        <BulkUploadModal onClose={closeModal} onSuccess={handleModalSuccess} />
      )}
      {modal?.type === "manageBanners" && (
        <BannerManagerModal data={modal.data} onClose={closeModal} onSuccess={handleModalSuccess} />
      )}
    </div>
  );
}
