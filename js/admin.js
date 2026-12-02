/* ==========================================================================
   MIL Y UN DETALLES — PANEL PRIVADO DE ADMINISTRACIÓN (js/admin.js)
   Supabase Auth + Consultas + CRUD de Productos + Auto-Ajuste de Fotos (3:4)
   ========================================================================== */

document.addEventListener("DOMContentLoaded", () => {
  const {
    BRAND,
    isConfigured,
    supabase,
    escapeHtml,
    formatPrice,
    buildWhatsAppUrl,
    normalizePeruvianPhone
  } = window.MYD;

  // Referencias generales del modal
  const adminModal = document.getElementById("adminModal");
  const adminShell = adminModal?.querySelector(".admin-shell");
  const openAdminBtn = document.getElementById("openAdminBtn");
  const closeAdminBtn = document.getElementById("closeAdminBtn");
  const adminLogoutBtn = document.getElementById("adminLogoutBtn");

  // Vistas de sesión y dashboard
  const adminLoginView = document.getElementById("adminLoginView");
  const adminDashboard = document.getElementById("adminDashboard");
  const adminLoginForm = document.getElementById("adminLoginForm");
  const adminEmailInput = document.getElementById("adminEmail");
  const adminPasswordInput = document.getElementById("adminPassword");
  const adminLoginFeedback = document.getElementById("adminLoginFeedback");

  // Pestañas y contadores
  const adminTabs = document.querySelectorAll(".admin-tab");
  const adminPanels = document.querySelectorAll(".admin-panel");
  const countConsultas = document.getElementById("countConsultas");
  const countProductos = document.getElementById("countProductos");

  // Pestaña Consultas
  const filterEstadoConsulta = document.getElementById("filterEstadoConsulta");
  const refreshConsultasBtn = document.getElementById("refreshConsultasBtn");
  const adminConsultasList = document.getElementById("adminConsultasList");

  // Pestaña Productos (Crear / Editar)
  const newProductForm = document.getElementById("newProductForm");
  const productFormTitle = document.getElementById("productFormTitle");
  const cancelEditProductBtn = document.getElementById("cancelEditProductBtn");
  const prodEditId = document.getElementById("prodEditId");
  const prodImgDetalleCurrent = document.getElementById("prodImgDetalleCurrent");
  const prodImgAmbienteCurrent = document.getElementById("prodImgAmbienteCurrent");

  const prodCodigo = document.getElementById("prodCodigo");
  const prodNombre = document.getElementById("prodNombre");
  const prodCategoria = document.getElementById("prodCategoria");
  const prodEtiqueta = document.getElementById("prodEtiqueta");
  const prodPrecio = document.getElementById("prodPrecio");
  const prodOrden = document.getElementById("prodOrden");
  const prodSubtitulo = document.getElementById("prodSubtitulo");
  const prodSpecs = document.getElementById("prodSpecs");
  const prodPaleta = document.getElementById("prodPaleta");
  const prodProtagonista = document.getElementById("prodProtagonista");
  const prodIdealPuertas = document.getElementById("prodIdealPuertas");
  const prodImgDetalleFile = document.getElementById("prodImgDetalleFile");
  const prodImgAmbienteFile = document.getElementById("prodImgAmbienteFile");
  const prodImgDetallePreview = document.getElementById("prodImgDetallePreview");
  const prodImgAmbientePreview = document.getElementById("prodImgAmbientePreview");
  const prodDestacado = document.getElementById("prodDestacado");
  const prodActivo = document.getElementById("prodActivo");
  const saveProductBtn = document.getElementById("saveProductBtn");
  const productFeedback = document.getElementById("productFeedback");
  const adminProductsList = document.getElementById("adminProductsList");

  const adminState = {
    session: null,
    consultas: [],
    productos: []
  };

  /* ------------------------------------------------------------------------
     1. UTILIDADES DE INTERFAZ Y FEEDBACK
  ------------------------------------------------------------------------ */
  function setFeedback(el, message, type) {
    if (!el) return;
    el.textContent = message;
    el.classList.remove("is-success", "is-error");
    if (type) el.classList.add(type);
  }

  function formatDate(isoString) {
    if (!isoString) return "";
    try {
      return new Intl.DateTimeFormat("es-PE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      }).format(new Date(isoString));
    } catch {
      return isoString;
    }
  }

  function setImagePreview(containerEl, src, label) {
    if (!containerEl) return;
    const img = containerEl.querySelector("img");
    const caption = containerEl.querySelector("span");

    if (src) {
      if (img) img.src = src;
      if (caption && label) caption.textContent = label;
      containerEl.classList.remove("hidden");
    } else {
      if (img) img.src = "";
      containerEl.classList.add("hidden");
    }
  }

  function openModal() {
    if (!adminModal) return;
    adminModal.classList.add("is-open");
    adminModal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    checkSession();
  }

  function closeModal() {
    if (!adminModal) return;
    adminModal.classList.remove("is-open");
    adminModal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (window.location.hash === "#admin") {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }

  openAdminBtn?.addEventListener("click", openModal);
  closeAdminBtn?.addEventListener("click", closeModal);
  adminModal?.addEventListener("click", (e) => {
    if (e.target === adminModal) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && adminModal?.classList.contains("is-open")) {
      closeModal();
    }
  });

  // Abrir directo si la URL termina en #admin
  if (window.location.hash === "#admin") {
    openModal();
  }

  // Cambio entre pestañas del Dashboard
  adminTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.tab;
      adminTabs.forEach((t) => t.classList.toggle("is-active", t === tab));
      adminPanels.forEach((panel) => {
        panel.classList.toggle("is-active", panel.id === `tab-${target}`);
      });
    });
  });

  /* ------------------------------------------------------------------------
     2. AUTENTICACIÓN CON SUPABASE AUTH
  ------------------------------------------------------------------------ */
  function updateAuthUI(session) {
    adminState.session = session;
    const isLogged = Boolean(session && session.user);

    adminLoginView?.classList.toggle("hidden", isLogged);
    adminDashboard?.classList.toggle("hidden", !isLogged);
    adminLogoutBtn?.classList.toggle("hidden", !isLogged);

    if (isLogged) {
      loadAdminConsultas();
      loadAdminProducts();
    }
  }

  async function checkSession() {
    if (!isConfigured || !supabase) {
      setFeedback(
        adminLoginFeedback,
        "No se detectó la conexión con Supabase. Verifica tus llaves en js/config.js.",
        "is-error"
      );
      return;
    }

    const { data, error } = await supabase.auth.getSession();
    if (error) {
      console.error("Error verificando sesión:", error);
      return;
    }
    updateAuthUI(data?.session || null);
  }

  if (isConfigured && supabase) {
    supabase.auth.onAuthStateChange((_event, session) => {
      if (adminModal?.classList.contains("is-open")) {
        updateAuthUI(session);
      } else {
        adminState.session = session;
      }
    });
  }

  adminLoginForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    setFeedback(adminLoginFeedback, "", null);

    if (!isConfigured || !supabase) {
      setFeedback(adminLoginFeedback, "Supabase no está configurado en js/config.js.", "is-error");
      return;
    }

    const email = adminEmailInput.value.trim();
    const password = adminPasswordInput.value;

    const submitBtn = adminLoginForm.querySelector('button[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Verificando...";
    }

    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;

      adminLoginForm.reset();
      updateAuthUI(data.session);
    } catch (err) {
      console.error("Error al iniciar sesión:", err);
      setFeedback(
        adminLoginFeedback,
        "Correo o contraseña incorrectos, o el usuario aún no está confirmado en Supabase.",
        "is-error"
      );
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Ingresar al Panel";
      }
    }
  });

  adminLogoutBtn?.addEventListener("click", async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    resetProductForm();
    updateAuthUI(null);
  });

  /* ------------------------------------------------------------------------
     3. GESTIÓN DE CONSULTAS Y PEDIDOS DE CLIENTES
  ------------------------------------------------------------------------ */
  async function loadAdminConsultas() {
    if (!supabase || !adminConsultasList) return;
    adminConsultasList.innerHTML = `<div class="admin-empty">Cargando consultas...</div>`;

    const { data, error } = await supabase
      .from("consultas")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error leyendo consultas:", error);
      adminConsultasList.innerHTML = `<div class="admin-empty">No se pudieron cargar las consultas. Revisa las políticas RLS en Supabase.</div>`;
      return;
    }

    adminState.consultas = data || [];
    if (countConsultas) countConsultas.textContent = String(adminState.consultas.length);
    renderConsultasList();
  }

  function renderConsultasList() {
    if (!adminConsultasList) return;
    const filterVal = filterEstadoConsulta?.value || "Todos";

    const rows =
      filterVal === "Todos"
        ? adminState.consultas
        : adminState.consultas.filter((c) => c.estado === filterVal);

    if (rows.length === 0) {
      adminConsultasList.innerHTML = `<div class="admin-empty">No hay consultas registradas en este estado todavía.</div>`;
      return;
    }

    const estados = ["Nuevo", "Contactado", "Confirmado", "Entregado", "Cancelado"];

    adminConsultasList.innerHTML = rows
      .map((c) => {
        const phoneNormalized = normalizePeruvianPhone(c.telefono);
        const waReply = `Hola ${c.nombre_cliente}, te escribe ${BRAND.contactName} de ${BRAND.name}. Recibimos tu solicitud por ${c.codigo_producto || "nuestros diseños"} (Cant: ${c.cantidad || 1}). ¡Con gusto te ayudo a coordinar tu pedido!`;

        return `
          <div class="admin-item" data-id="${escapeHtml(c.id)}">
            <div class="admin-item-head">
              <span class="admin-item-title">${escapeHtml(c.nombre_cliente)} — ${escapeHtml(c.codigo_producto || "Consulta general")} (x${escapeHtml(c.cantidad || 1)})</span>
              <span class="status-badge status-${escapeHtml(c.estado || "Nuevo")}">${escapeHtml(c.estado || "Nuevo")}</span>
            </div>

            <div class="admin-item-meta">
              <span>📞 ${escapeHtml(c.telefono)}</span>
              ${c.email ? `<span>✉️ <a href="mailto:${escapeHtml(c.email)}">${escapeHtml(c.email)}</a></span>` : ""}
              <span>📍 ${escapeHtml(c.ciudad || "Sin ciudad")}</span>
              <span>🕒 ${escapeHtml(formatDate(c.created_at))}</span>
            </div>

            ${c.mensaje ? `<div class="admin-item-msg">${escapeHtml(c.mensaje)}</div>` : ""}

            <div class="admin-item-actions">
              <select class="js-status-select" data-id="${escapeHtml(c.id)}" aria-label="Cambiar estado de consulta">
                ${estados
                  .map(
                    (st) =>
                      `<option value="${st}" ${st === c.estado ? "selected" : ""}>Estado: ${st}</option>`
                  )
                  .join("")}
              </select>

              ${
                phoneNormalized
                  ? `<a href="${buildWhatsAppUrl(waReply, phoneNormalized)}" target="_blank" rel="noopener" class="btn-ghost">Responder WhatsApp</a>`
                  : ""
              }

              <button type="button" class="btn-danger-sm js-delete-consulta" data-id="${escapeHtml(c.id)}">
                Eliminar
              </button>
            </div>
          </div>
        `;
      })
      .join("");

    // Evento: cambiar estado
    adminConsultasList.querySelectorAll(".js-status-select").forEach((sel) => {
      sel.addEventListener("change", async () => {
        const id = sel.dataset.id;
        const nuevoEstado = sel.value;
        const { error } = await supabase
          .from("consultas")
          .update({ estado: nuevoEstado })
          .eq("id", id);

        if (error) {
          alert("No se pudo actualizar el estado.");
          return;
        }
        const item = adminState.consultas.find((c) => c.id === id);
        if (item) item.estado = nuevoEstado;
        renderConsultasList();
      });
    });

    // Evento: eliminar consulta
    adminConsultasList.querySelectorAll(".js-delete-consulta").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("¿Seguro que deseas eliminar esta consulta permanentemente?")) return;
        const id = btn.dataset.id;
        const { error } = await supabase.from("consultas").delete().eq("id", id);
        if (error) {
          alert("No se pudo eliminar la consulta.");
          return;
        }
        adminState.consultas = adminState.consultas.filter((c) => c.id !== id);
        if (countConsultas) countConsultas.textContent = String(adminState.consultas.length);
        renderConsultasList();
      });
    });
  }

  filterEstadoConsulta?.addEventListener("change", renderConsultasList);
  refreshConsultasBtn?.addEventListener("click", loadAdminConsultas);

  /* ------------------------------------------------------------------------
     4. AUTO-AJUSTE Y SUBIDA DE FOTOS A SUPABASE STORAGE (PROPORCIÓN 3:4)
  ------------------------------------------------------------------------ */
  function optimizeProductImage(file, targetW = 900, targetH = 1200, quality = 0.86) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("No se pudo leer el archivo de imagen."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("El archivo seleccionado no es una imagen válida."));
        img.onload = () => {
          const canvas = document.createElement("canvas");
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext("2d");

          // Recorte centrado inteligente (cover) para proporción exacta 3:4 sin deformar
          const targetRatio = targetW / targetH;
          const srcRatio = img.width / img.height;

          let sx = 0;
          let sy = 0;
          let sw = img.width;
          let sh = img.height;

          if (srcRatio > targetRatio) {
            sw = img.height * targetRatio;
            sx = (img.width - sw) / 2;
          } else {
            sh = img.width / targetRatio;
            sy = (img.height - sh) / 2;
          }

          ctx.fillStyle = "#07120e";
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

          canvas.toBlob(
            (blob) => {
              if (!blob) {
                reject(new Error("No se pudo optimizar la imagen."));
                return;
              }
              resolve(blob);
            },
            "image/jpeg",
            quality
          );
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function uploadOptimizedImage(file, code, suffix) {
    const optimizedBlob = await optimizeProductImage(file);
    const cleanCode = String(code || "prod")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    const filePath = `productos/${cleanCode}-${suffix}-${Date.now()}.jpg`;

    const { error: uploadError } = await supabase.storage
      .from(BRAND.storageBucket)
      .upload(filePath, optimizedBlob, {
        cacheControl: "3600",
        upsert: true,
        contentType: "image/jpeg"
      });

    if (uploadError) throw uploadError;

    const { data: urlData } = supabase.storage
      .from(BRAND.storageBucket)
      .getPublicUrl(filePath);

    return urlData.publicUrl;
  }

  // Vista previa inmediata al seleccionar fotos desde PC o celular
  prodImgDetalleFile?.addEventListener("change", () => {
    const file = prodImgDetalleFile.files?.[0];
    if (file) {
      const localUrl = URL.createObjectURL(file);
      setImagePreview(prodImgDetallePreview, localUrl, "Nueva foto principal (se auto-ajustará a 3:4)");
    } else {
      setImagePreview(prodImgDetallePreview, prodImgDetalleCurrent.value, "Foto principal actual");
    }
  });

  prodImgAmbienteFile?.addEventListener("change", () => {
    const file = prodImgAmbienteFile.files?.[0];
    if (file) {
      const localUrl = URL.createObjectURL(file);
      setImagePreview(prodImgAmbientePreview, localUrl, "Nueva foto en puerta (se auto-ajustará a 3:4)");
    } else {
      setImagePreview(prodImgAmbientePreview, prodImgAmbienteCurrent.value, "Foto ambiente actual");
    }
  });

  /* ------------------------------------------------------------------------
     5. CREAR, EDITAR Y ADMINISTRAR PRODUCTOS (ACTUALIZA TODA LA WEB)
  ------------------------------------------------------------------------ */
  function resetProductForm() {
    if (!newProductForm) return;
    newProductForm.reset();

    prodEditId.value = "";
    prodImgDetalleCurrent.value = "";
    prodImgAmbienteCurrent.value = "";

    const nextOrder =
      adminState.productos.reduce((max, p) => Math.max(max, Number(p.orden) || 0), 0) + 1;
    if (prodOrden) prodOrden.value = String(nextOrder);
    if (prodCategoria) prodCategoria.value = "Navidad 2026";
    if (prodDestacado) prodDestacado.checked = true;
    if (prodActivo) prodActivo.checked = true;

    if (productFormTitle) productFormTitle.textContent = "Agregar Nuevo Producto al Catálogo";
    if (saveProductBtn) saveProductBtn.textContent = "Publicar Producto en la Web";
    cancelEditProductBtn?.classList.add("hidden");

    setImagePreview(prodImgDetallePreview, "");
    setImagePreview(prodImgAmbientePreview, "");
    setFeedback(productFeedback, "", null);
  }

  function startEditProduct(product) {
    if (!product) return;

    prodEditId.value = product.id;
    prodCodigo.value = product.codigo || "";
    prodNombre.value = product.nombre || "";
    prodCategoria.value = product.categoria || "Navidad 2026";
    prodEtiqueta.value = product.etiqueta || "";
    prodPrecio.value = product.precio !== null && product.precio !== undefined ? product.precio : "";
    prodOrden.value = product.orden || 1;
    prodSubtitulo.value = product.subtitulo || "";
    prodSpecs.value = Array.isArray(product.especificaciones)
      ? product.especificaciones.join("\n")
      : "";
    prodPaleta.value = product.paleta_principal || "";
    prodProtagonista.value = product.protagonista || "";
    prodIdealPuertas.value = product.ideal_puertas || "";
    prodDestacado.checked = Boolean(product.destacado_bouquet);
    prodActivo.checked = product.activo !== false;

    prodImgDetalleCurrent.value = product.imagen_detalle || "";
    prodImgAmbienteCurrent.value = product.imagen_ambiente || "";
    prodImgDetalleFile.value = "";
    prodImgAmbienteFile.value = "";

    setImagePreview(prodImgDetallePreview, product.imagen_detalle, "Foto principal actual (sube otra solo si deseas cambiarla)");
    setImagePreview(prodImgAmbientePreview, product.imagen_ambiente, "Foto en puerta actual (sube otra solo si deseas cambiarla)");

    if (productFormTitle) productFormTitle.textContent = `Editando Producto: ${product.codigo}`;
    if (saveProductBtn) saveProductBtn.textContent = "Guardar Cambios en la Web";
    cancelEditProductBtn?.classList.remove("hidden");
    setFeedback(productFeedback, "", null);

    adminShell?.scrollTo({ top: 0, behavior: "smooth" });
  }

  cancelEditProductBtn?.addEventListener("click", resetProductForm);

  async function loadAdminProducts() {
    if (!supabase || !adminProductsList) return;
    adminProductsList.innerHTML = `<div class="admin-empty">Cargando productos...</div>`;

    const { data, error } = await supabase
      .from("productos")
      .select("*")
      .order("orden", { ascending: true })
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error leyendo productos:", error);
      adminProductsList.innerHTML = `<div class="admin-empty">No se pudieron cargar los productos desde Supabase.</div>`;
      return;
    }

    adminState.productos = data || [];
    if (countProductos) countProductos.textContent = String(adminState.productos.length);

    // Sugerir siguiente número de orden si no estamos editando
    if (!prodEditId.value && prodOrden) {
      const nextOrder =
        adminState.productos.reduce((max, p) => Math.max(max, Number(p.orden) || 0), 0) + 1;
      prodOrden.value = String(nextOrder);
    }

    renderAdminProductsList();
  }

  function renderAdminProductsList() {
    if (!adminProductsList) return;

    if (adminState.productos.length === 0) {
      adminProductsList.innerHTML = `<div class="admin-empty">Aún no hay productos registrados en la base de datos.</div>`;
      return;
    }

    adminProductsList.innerHTML = adminState.productos
      .map(
        (p) => `
          <div class="admin-item" data-id="${escapeHtml(p.id)}">
            <div class="admin-product-row">
              <img src="${escapeHtml(p.imagen_detalle)}" alt="${escapeHtml(p.nombre)}" class="admin-product-thumb" />
              <div class="admin-product-info">
                <div class="admin-item-head">
                  <span class="admin-item-title">${escapeHtml(p.codigo)} — ${escapeHtml(p.nombre)}</span>
                  <div class="admin-badge-group">
                    <span class="admin-pill-badge">Orden #${escapeHtml(p.orden || 1)}</span>
                    ${p.destacado_bouquet ? `<span class="admin-pill-badge is-gold">En Bouquet</span>` : ""}
                    ${p.activo === false ? `<span class="admin-pill-badge is-muted">Oculto</span>` : ""}
                  </div>
                </div>
                <div class="admin-item-meta">
                  <span>🏷️ ${escapeHtml(p.categoria || "Sin categoría")}</span>
                  <span>💰 ${escapeHtml(formatPrice(p.precio))}</span>
                  ${p.paleta_principal ? `<span>🎨 ${escapeHtml(p.paleta_principal)}</span>` : ""}
                </div>
              </div>
            </div>

            <div class="admin-item-actions">
              <button type="button" class="btn-gold-sm js-edit-product" data-id="${escapeHtml(p.id)}">
                Editar
              </button>
              <button type="button" class="btn-ghost js-toggle-bouquet" data-id="${escapeHtml(p.id)}">
                ${p.destacado_bouquet ? "Quitar del Bouquet" : "Destacar en Bouquet"}
              </button>
              <button type="button" class="btn-ghost js-toggle-activo" data-id="${escapeHtml(p.id)}">
                ${p.activo === false ? "Mostrar en web" : "Ocultar"}
              </button>
              <button type="button" class="btn-danger-sm js-delete-product" data-id="${escapeHtml(p.id)}">
                Eliminar
              </button>
            </div>
          </div>
        `
      )
      .join("");

    // Editar producto
    adminProductsList.querySelectorAll(".js-edit-product").forEach((btn) => {
      btn.addEventListener("click", () => {
        const prod = adminState.productos.find((p) => p.id === btn.dataset.id);
        startEditProduct(prod);
      });
    });

    // Activar/quitar del Bouquet superior en 1 clic
    adminProductsList.querySelectorAll(".js-toggle-bouquet").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const prod = adminState.productos.find((p) => p.id === btn.dataset.id);
        if (!prod) return;

        const { error } = await supabase
          .from("productos")
          .update({ destacado_bouquet: !prod.destacado_bouquet })
          .eq("id", prod.id);

        if (error) {
          alert("No se pudo actualizar el Bouquet.");
          return;
        }
        await loadAdminProducts();
        if (typeof window.MYD.reloadCatalog === "function") {
          await window.MYD.reloadCatalog();
        }
      });
    });

    // Ocultar/mostrar producto en la web pública
    adminProductsList.querySelectorAll(".js-toggle-activo").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const prod = adminState.productos.find((p) => p.id === btn.dataset.id);
        if (!prod) return;

        const { error } = await supabase
          .from("productos")
          .update({ activo: prod.activo === false })
          .eq("id", prod.id);

        if (error) {
          alert("No se pudo cambiar la visibilidad.");
          return;
        }
        await loadAdminProducts();
        if (typeof window.MYD.reloadCatalog === "function") {
          await window.MYD.reloadCatalog();
        }
      });
    });

    // Eliminar producto
    adminProductsList.querySelectorAll(".js-delete-product").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const prod = adminState.productos.find((p) => p.id === btn.dataset.id);
        if (!prod) return;
        if (!confirm(`¿Seguro que deseas eliminar "${prod.codigo} - ${prod.nombre}" del catálogo?`)) return;

        const { error } = await supabase.from("productos").delete().eq("id", prod.id);
        if (error) {
          alert("No se pudo eliminar el producto.");
          return;
        }

        if (prodEditId.value === prod.id) {
          resetProductForm();
        }
        await loadAdminProducts();
        if (typeof window.MYD.reloadCatalog === "function") {
          await window.MYD.reloadCatalog();
        }
      });
    });
  }

  // Envío del formulario (Crear o Actualizar)
  newProductForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    setFeedback(productFeedback, "", null);

    const isEditing = Boolean(prodEditId.value);
    const codigo = prodCodigo.value.trim().toUpperCase();
    const nombre = prodNombre.value.trim();
    const categoria = prodCategoria.value.trim() || "Colección";
    const detalleFile = prodImgDetalleFile.files?.[0] || null;
    const ambienteFile = prodImgAmbienteFile.files?.[0] || null;

    if (!codigo || !nombre) {
      setFeedback(productFeedback, "Completa al menos el código y el nombre del producto.", "is-error");
      return;
    }

    if (!isEditing && !detalleFile) {
      setFeedback(
        productFeedback,
        "Selecciona la Foto Principal / Detalle para publicar el nuevo producto.",
        "is-error"
      );
      return;
    }

    saveProductBtn.disabled = true;
    saveProductBtn.textContent = isEditing ? "Optimizando y guardando..." : "Optimizando foto y publicando...";

    try {
      let imagenDetalleUrl = prodImgDetalleCurrent.value;
      let imagenAmbienteUrl = prodImgAmbienteCurrent.value || null;

      if (detalleFile) {
        imagenDetalleUrl = await uploadOptimizedImage(detalleFile, codigo, "detalle");
      }

      if (ambienteFile) {
        imagenAmbienteUrl = await uploadOptimizedImage(ambienteFile, codigo, "ambiente");
      }

      const specsArray = prodSpecs.value
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);

      const precioRaw = prodPrecio.value.trim();
      const payload = {
        codigo,
        nombre,
        categoria,
        etiqueta: prodEtiqueta.value.trim() || "Edición Exclusiva",
        precio: precioRaw === "" ? null : Number(precioRaw),
        orden: Number(prodOrden.value) || 1,
        subtitulo: prodSubtitulo.value.trim() || null,
        especificaciones: specsArray,
        paleta_principal: prodPaleta.value.trim() || null,
        protagonista: prodProtagonista.value.trim() || null,
        ideal_puertas: prodIdealPuertas.value.trim() || null,
        imagen_detalle: imagenDetalleUrl,
        imagen_ambiente: imagenAmbienteUrl,
        destacado_bouquet: Boolean(prodDestacado.checked),
        activo: Boolean(prodActivo.checked)
      };

      if (isEditing) {
        const { error } = await supabase
          .from("productos")
          .update(payload)
          .eq("id", prodEditId.value);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("productos").insert([payload]);
        if (error) throw error;
      }

      await loadAdminProducts();
      if (typeof window.MYD.reloadCatalog === "function") {
        await window.MYD.reloadCatalog();
      }

      resetProductForm();
      setFeedback(
        productFeedback,
        isEditing
          ? `¡Listo! Se actualizaron los datos de ${codigo} en el Bouquet, Catálogo y Comparativa.`
          : `¡Publicado! ${codigo} ya aparece en vivo en tu página web.`,
        "is-success"
      );
    } catch (err) {
      console.error("Error guardando producto:", err);
      const isDuplicate = String(err?.message || "").toLowerCase().includes("duplicate");
      setFeedback(
        productFeedback,
        isDuplicate
          ? `Ya existe un producto con el código ${codigo}. Usa otro código único o edita el existente.`
          : `Error al guardar: ${err?.message || "Verifica permisos del bucket catalogo y RLS en Supabase."}`,
        "is-error"
      );
    } finally {
      saveProductBtn.disabled = false;
      saveProductBtn.textContent = prodEditId.value
        ? "Guardar Cambios en la Web"
        : "Publicar Producto en la Web";
    }
  });
});
