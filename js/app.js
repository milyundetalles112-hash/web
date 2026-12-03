/* ==========================================================================
   MIL Y UN DETALLES — LÓGICA PRINCIPAL PÚBLICA COMPLETA (js/app.js)
   Incluye: Intro + Bouquet Escalable + Catálogo + Comparativa Dinámica +
            Asesor de Puertas + Formulario de Consultas (Supabase)
   ========================================================================== */

document.addEventListener("DOMContentLoaded", () => {
  const {
    BRAND,
    FALLBACK_PRODUCTS,
    isConfigured,
    supabase,
    escapeHtml,
    formatPrice,
    buildWhatsAppUrl
  } = window.MYD;

  const state = {
    products: [],
    featured: [],
    activeBouquetIndex: 0,
    activeCategory: "Todos"
  };

  // Referencias del DOM
  const introReveal = document.getElementById("introReveal");
  const introVideo = document.getElementById("introVideo");
  const introSkipBtn = document.getElementById("introSkipBtn");

  const stickyNav = document.getElementById("stickyNav");
  const menuToggle = document.getElementById("menuToggle");
  const navLinks = document.getElementById("navLinks");
  const bouquetStage = document.getElementById("bouquetStage");
  const bouquetDots = document.getElementById("bouquetDots");
  const categoryFilters = document.getElementById("categoryFilters");
  const catalogGrid = document.getElementById("catalogGrid");
  const compareTableBody = document.getElementById("compareTableBody");
  const productSelect = document.getElementById("codigo_producto");
  const inquiryForm = document.getElementById("inquiryForm");
  const inquiryFeedback = document.getElementById("inquiryFeedback");
  const submitInquiryBtn = document.getElementById("submitInquiryBtn");

  // Asesor de Puertas
  const doorSwatches = document.getElementById("doorSwatches");
  const advisorStage = document.getElementById("advisorStage");

  // Lightbox
  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightboxImg");
  const lightboxCaption = document.getElementById("lightboxCaption");
  const lightboxClose = document.getElementById("lightboxClose");

  /* ------------------------------------------------------------------------
     0. CORTINILLA DE BIENVENIDA CINEMATOGRÁFICA (PROPUESTA A)
  ------------------------------------------------------------------------ */
  function initIntroReveal() {
    if (!introReveal) return;

    const alreadySeen = document.documentElement.classList.contains("intro-seen");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isDirectAdmin = window.location.hash === "#admin";

    if (alreadySeen || reducedMotion || isDirectAdmin) {
      introReveal.classList.add("is-gone");
      return;
    }

    let closed = false;
    let fallbackTimer = null;

    document.body.style.overflow = "hidden";

    function closeIntro() {
      if (closed) return;
      closed = true;

      if (fallbackTimer) clearTimeout(fallbackTimer);

      try {
        sessionStorage.setItem("myd_intro_seen", "1");
      } catch (e) {}

      document.documentElement.classList.add("intro-seen");
      introReveal.classList.add("is-exiting");

      const adminOpen = document.getElementById("adminModal")?.classList.contains("is-open");
      if (!adminOpen) {
        document.body.style.overflow = "";
      }

      setTimeout(() => {
        introReveal.classList.add("is-gone");
        if (introVideo) {
          introVideo.pause();
        }
      }, 850);
    }

    introSkipBtn?.addEventListener("click", closeIntro);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !closed) closeIntro();
    });

    // Seguro máximo de 4.8 s para el video de 4 s
    fallbackTimer = setTimeout(closeIntro, 4800);

    if (introVideo) {
      introVideo.muted = true;

      introVideo.addEventListener("ended", closeIntro, { once: true });

      introVideo.addEventListener(
        "error",
        () => {
          clearTimeout(fallbackTimer);
          fallbackTimer = setTimeout(closeIntro, 2000);
        },
        { once: true }
      );

      const playPromise = introVideo.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          clearTimeout(fallbackTimer);
          fallbackTimer = setTimeout(closeIntro, 2200);
        });
      }
    }
  }

  /* ------------------------------------------------------------------------
     1. PARTÍCULAS DORADAS AMBIENTALES (CANVAS LIGERO)
  ------------------------------------------------------------------------ */
  function initGoldDust() {
    const canvas = document.getElementById("goldDust");
    if (!canvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = canvas.getContext("2d");
    let particles = [];
    const count = window.innerWidth < 768 ? 24 : 46;

    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }

    function createParticles() {
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: Math.random() * 1.8 + 0.6,
        vy: -(Math.random() * 0.28 + 0.08),
        vx: (Math.random() - 0.5) * 0.16,
        alpha: Math.random() * 0.5 + 0.15
      }));
    }

    function animate() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of particles) {
        p.y += p.vy;
        p.x += p.vx;
        if (p.y < -10) {
          p.y = canvas.height + 10;
          p.x = Math.random() * canvas.width;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(246, 231, 190, ${p.alpha})`;
        ctx.fill();
      }
      requestAnimationFrame(animate);
    }

    resize();
    createParticles();
    animate();
    window.addEventListener("resize", () => {
      resize();
      createParticles();
    });
  }

  /* ------------------------------------------------------------------------
     2. NAVEGACIÓN FLOTANTE Y MENÚ MÓVIL
  ------------------------------------------------------------------------ */
  function initNavigation() {
    const onScroll = () => {
      if (window.scrollY > 280) {
        stickyNav?.classList.add("is-visible");
      } else {
        stickyNav?.classList.remove("is-visible");
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    menuToggle?.addEventListener("click", () => {
      const open = navLinks.classList.toggle("is-open");
      menuToggle.classList.toggle("is-active", open);
      menuToggle.setAttribute("aria-expanded", String(open));
    });

    navLinks?.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        navLinks.classList.remove("is-open");
        menuToggle?.classList.remove("is-active");
        menuToggle?.setAttribute("aria-expanded", "false");
      });
    });
  }

  /* ------------------------------------------------------------------------
     3. CARGA Y SINCRONIZACIÓN TOTAL DEL CATÁLOGO (SUPABASE + RESPALDO)
  ------------------------------------------------------------------------ */
  async function loadProducts() {
    let data = null;

    if (isConfigured && supabase) {
      try {
        const response = await supabase
          .from("productos")
          .select("*")
          .eq("activo", true)
          .order("orden", { ascending: true })
          .order("created_at", { ascending: false });

        if (!response.error && Array.isArray(response.data) && response.data.length > 0) {
          data = response.data;
        }
      } catch (err) {
        console.warn("Usando catálogo local de respaldo:", err);
      }
    }

    state.products = data || FALLBACK_PRODUCTS;

    // Validar que la categoría activa siga existiendo tras editar/eliminar
    const availableCats = new Set(state.products.map((p) => p.categoria || "Colección"));
    if (state.activeCategory !== "Todos" && !availableCats.has(state.activeCategory)) {
      state.activeCategory = "Todos";
    }

    // Actualizar automáticamente los pétalos destacados del Bouquet superior
    const featured = state.products.filter((p) => p.destacado_bouquet);
    state.featured = featured.length > 0 ? featured : state.products.slice(0, 3);
    state.activeBouquetIndex = Math.min(
      Math.floor(state.featured.length / 2),
      Math.max(0, state.featured.length - 1)
    );

    // Sincronizar todas las secciones dinámicas de la web en un solo paso
    renderBouquet();
    renderCategoryFilters();
    renderCatalog();
    renderCompareTable();
    populateProductSelect();
    renderDoorRecommendation();
  }

  // Exponer recarga en vivo para el Panel Admin (js/admin.js)
  window.MYD.reloadCatalog = loadProducts;

  /* ------------------------------------------------------------------------
     4. MOTOR DEL BOUQUET RADIAL (ESCALABLE A N PRODUCTOS DESTACADOS)
  ------------------------------------------------------------------------ */
  function getPetalPosition(index, activeIndex, total) {
    if (total === 1) return "center";
    if (total === 2) return index === activeIndex ? "center" : "right";

    let diff = (index - activeIndex + total) % total;
    if (diff > total / 2) diff -= total;

    if (diff === 0) return "center";
    if (diff === -1) return "left";
    if (diff === 1) return "right";
    if (diff === -2) return "far-left";
    if (diff === 2) return "far-right";
    return "hidden";
  }

  function renderBouquet() {
    if (!bouquetStage || !bouquetDots) return;
    const items = state.featured;

    bouquetStage.innerHTML = items
      .map((item, idx) => {
        const pos = getPetalPosition(idx, state.activeBouquetIndex, items.length);
        return `
          <article class="bouquet-petal" data-index="${idx}" data-position="${pos}" data-code="${escapeHtml(item.codigo)}">
            <div class="petal-frame">
              <img src="${escapeHtml(item.imagen_detalle)}" alt="${escapeHtml(item.codigo)} - ${escapeHtml(item.nombre)}" loading="eager" />
              <div class="petal-overlay">
                <span class="petal-code">${escapeHtml(item.codigo)}</span>
                <h3 class="petal-title">${escapeHtml(item.nombre)}</h3>
                <span class="petal-cta">Ver en catálogo →</span>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    bouquetDots.innerHTML = items
      .map(
        (item, idx) => `
          <button
            type="button"
            class="bouquet-dot ${idx === state.activeBouquetIndex ? "is-active" : ""}"
            data-target="${idx}"
            role="tab"
            aria-selected="${idx === state.activeBouquetIndex}"
          >
            ${escapeHtml(item.codigo)}
          </button>
        `
      )
      .join("");

    bouquetStage.querySelectorAll(".bouquet-petal").forEach((petal) => {
      petal.addEventListener("click", () => {
        const idx = Number(petal.dataset.index);
        if (idx !== state.activeBouquetIndex) {
          setBouquetActive(idx);
        } else {
          scrollToProductCard(petal.dataset.code);
        }
      });
    });

    bouquetDots.querySelectorAll(".bouquet-dot").forEach((dot) => {
      dot.addEventListener("click", () => {
        setBouquetActive(Number(dot.dataset.target));
      });
    });
  }

  function setBouquetActive(newIndex) {
    const total = state.featured.length;
    if (total === 0) return;

    state.activeBouquetIndex = (newIndex + total) % total;

    bouquetStage.querySelectorAll(".bouquet-petal").forEach((petal) => {
      const idx = Number(petal.dataset.index);
      petal.dataset.position = getPetalPosition(idx, state.activeBouquetIndex, total);
    });

    bouquetDots.querySelectorAll(".bouquet-dot").forEach((dot) => {
      const active = Number(dot.dataset.target) === state.activeBouquetIndex;
      dot.classList.toggle("is-active", active);
      dot.setAttribute("aria-selected", String(active));
    });
  }

  function initBouquetSwipe() {
    if (!bouquetStage) return;
    let startX = 0;

    bouquetStage.addEventListener(
      "touchstart",
      (e) => {
        startX = e.changedTouches[0].clientX;
      },
      { passive: true }
    );

    bouquetStage.addEventListener(
      "touchend",
      (e) => {
        const deltaX = e.changedTouches[0].clientX - startX;
        if (Math.abs(deltaX) > 40) {
          if (deltaX < 0) {
            setBouquetActive(state.activeBouquetIndex + 1);
          } else {
            setBouquetActive(state.activeBouquetIndex - 1);
          }
        }
      },
      { passive: true }
    );
  }

  function scrollToProductCard(code) {
    state.activeCategory = "Todos";
    renderCategoryFilters();
    renderCatalog();

    const target = document.getElementById(`prod-${code}`);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
    } else {
      document.getElementById("catalogo")?.scrollIntoView({ behavior: "smooth" });
    }
  }

  /* ------------------------------------------------------------------------
     5. FILTROS, TARJETAS DEL CATÁLOGO Y TABLA COMPARATIVA DINÁMICA
  ------------------------------------------------------------------------ */
  function renderCategoryFilters() {
    if (!categoryFilters) return;
    const categories = ["Todos", ...new Set(state.products.map((p) => p.categoria || "Colección"))];

    categoryFilters.innerHTML = categories
      .map(
        (cat) => `
          <button
            type="button"
            class="filter-chip ${cat === state.activeCategory ? "is-active" : ""}"
            data-category="${escapeHtml(cat)}"
            role="tab"
            aria-selected="${cat === state.activeCategory}"
          >
            ${escapeHtml(cat)}
          </button>
        `
      )
      .join("");

    categoryFilters.querySelectorAll(".filter-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeCategory = btn.dataset.category;
        renderCategoryFilters();
        renderCatalog();
      });
    });
  }

  function renderCatalog() {
    if (!catalogGrid) return;

    const list =
      state.activeCategory === "Todos"
        ? state.products
        : state.products.filter((p) => (p.categoria || "Colección") === state.activeCategory);

    if (list.length === 0) {
      catalogGrid.innerHTML = `<div class="catalog-loading">Pronto incorporaremos nuevas piezas en esta categoría.</div>`;
      return;
    }

    catalogGrid.innerHTML = list
      .map((item) => {
        const specs = Array.isArray(item.especificaciones) ? item.especificaciones : [];
        const hasAmbiente = Boolean(item.imagen_ambiente && item.imagen_ambiente.trim() !== "");
        const waText = `Hola ${BRAND.contactName}, visito la web de ${BRAND.name} y me interesa reservar el modelo ${item.codigo} (${item.nombre}).`;

        return `
          <article class="product-card" id="prod-${escapeHtml(item.codigo)}">
            <div class="product-media">
              <span class="product-badge">${escapeHtml(item.etiqueta || item.categoria || "Exclusivo")}</span>
              <button class="zoom-btn" type="button" aria-label="Ampliar foto de ${escapeHtml(item.nombre)}">⤢</button>
              <img
                src="${escapeHtml(item.imagen_detalle)}"
                data-detalle="${escapeHtml(item.imagen_detalle)}"
                data-ambiente="${escapeHtml(item.imagen_ambiente || "")}"
                alt="${escapeHtml(item.codigo)} - ${escapeHtml(item.nombre)}"
                class="product-img"
                loading="lazy"
              />
              ${
                hasAmbiente
                  ? `
                <div class="view-switcher">
                  <button type="button" class="switch-btn is-active" data-view="detalle">Detalle</button>
                  <button type="button" class="switch-btn" data-view="ambiente">En Puerta</button>
                </div>`
                  : ""
              }
            </div>

            <div class="product-body">
              <span class="product-code">${escapeHtml(item.codigo)} • ${escapeHtml(item.categoria || "Exclusivo")}</span>
              <h3>${escapeHtml(item.nombre)}</h3>
              ${item.subtitulo ? `<p class="product-tagline">${escapeHtml(item.subtitulo)}</p>` : ""}

              ${
                specs.length > 0
                  ? `<ul class="specs-list">${specs.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ul>`
                  : ""
              }

              <div class="product-footer">
                <span class="price-tag">${escapeHtml(formatPrice(item.precio))}</span>
                <div class="product-actions">
                  <button
                    type="button"
                    class="btn-gold-sm js-reserve-btn"
                    data-code="${escapeHtml(item.codigo)} - ${escapeHtml(item.nombre)}"
                  >
                    Reservar
                  </button>
                  <a
                    href="${buildWhatsAppUrl(waText)}"
                    target="_blank"
                    rel="noopener"
                    class="btn-wa-mini"
                    title="Consultar este modelo por WhatsApp"
                    aria-label="WhatsApp ${escapeHtml(item.codigo)}"
                  >
                    <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18"><path d="M12.03 2a10 10 0 0 0-8.65 15.01L2 22l5.15-1.35A10 10 0 1 0 12.03 2zm5.82 14.12c-.25.7-1.45 1.34-2 1.42-.51.08-1.15.11-1.85-.11-.43-.14-.98-.32-1.69-.63-2.98-1.29-4.92-4.29-5.07-4.49-.15-.2-1.21-1.61-1.21-3.07 0-1.46.77-2.18 1.04-2.48.27-.3.59-.37.79-.37.2 0 .39.01.56.01.18.01.42-.07.66.5.25.59.84 2.05.91 2.2.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.38-.45.51-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.05 1.13 1.01 2.09 1.32 2.39 1.47.3.15.47.12.64-.08.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.72.81 2.02.96.3.15.49.22.56.34.08.13.08.73-.17 1.43z"/></svg>
                  </a>
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    bindCatalogCardEvents();
  }

  function bindCatalogCardEvents() {
    catalogGrid.querySelectorAll(".product-card").forEach((card) => {
      const img = card.querySelector(".product-img");
      const title = card.querySelector("h3")?.textContent || "";
      const code = card.querySelector(".product-code")?.textContent || "";

      card.querySelectorAll(".switch-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const view = btn.dataset.view;
          const nextSrc = view === "ambiente" ? img.dataset.ambiente : img.dataset.detalle;
          if (!nextSrc) return;

          img.src = nextSrc;
          card.querySelectorAll(".switch-btn").forEach((b) => b.classList.remove("is-active"));
          btn.classList.add("is-active");
        });
      });

      card.querySelector(".zoom-btn")?.addEventListener("click", () => {
        openLightbox(img.src, `${code} — ${title}`);
      });

      card.querySelector(".js-reserve-btn")?.addEventListener("click", (e) => {
        const value = e.currentTarget.dataset.code;
        if (productSelect) {
          productSelect.value = value;
        }
        document.getElementById("consultas")?.scrollIntoView({ behavior: "smooth" });
        setTimeout(() => document.getElementById("nombre_cliente")?.focus(), 550);
      });
    });
  }

  function renderCompareTable() {
    if (!compareTableBody) return;

    compareTableBody.innerHTML = state.products
      .map((item) => {
        const paleta = item.paleta_principal || item.categoria || "Colección Boutique";
        const protagonista = item.protagonista || item.etiqueta || "Diseño artesanal";
        const ideal = item.ideal_puertas || item.subtitulo || "Decoración y regalo especial";

        return `
          <tr>
            <td><strong>${escapeHtml(item.codigo)}</strong></td>
            <td>${escapeHtml(item.nombre)}</td>
            <td>${escapeHtml(paleta)}</td>
            <td>${escapeHtml(protagonista)}</td>
            <td>${escapeHtml(ideal)}</td>
          </tr>
        `;
      })
      .join("");
  }

  function populateProductSelect() {
    if (!productSelect) return;
    const currentVal = productSelect.value;

    const options = state.products
      .map((p) => {
        const label = `${p.codigo} - ${p.nombre}`;
        return `<option value="${escapeHtml(label)}">${escapeHtml(label)}</option>`;
      })
      .join("");

    productSelect.innerHTML = `
      <option value="">Selecciona un modelo...</option>
      ${options}
      <option value="Pedido Personalizado">Pedido personalizado / Varios modelos</option>
    `;

    if (currentVal && [...productSelect.options].some((opt) => opt.value === currentVal)) {
      productSelect.value = currentVal;
    }
  }

  /* ------------------------------------------------------------------------
     6. LIGHTBOX (VISOR DE FOTOS)
  ------------------------------------------------------------------------ */
  function openLightbox(src, caption) {
    lightboxImg.src = src;
    lightboxCaption.textContent = caption;
    lightbox.classList.add("is-open");
    lightbox.setAttribute("aria-hidden", "false");
  }

  function closeLightbox() {
    lightbox.classList.remove("is-open");
    lightbox.setAttribute("aria-hidden", "true");
  }

  lightboxClose?.addEventListener("click", closeLightbox);
  lightbox?.addEventListener("click", (e) => {
    if (e.target === lightbox) closeLightbox();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && lightbox?.classList.contains("is-open")) {
      closeLightbox();
    }
  });

  /* ------------------------------------------------------------------------
     7. FORMULARIO DE CONSULTAS Y PEDIDOS → SUPABASE
  ------------------------------------------------------------------------ */
  function setFeedback(el, message, type) {
    el.textContent = message;
    el.classList.remove("is-success", "is-error");
    if (type) el.classList.add(type);
  }

  inquiryForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    setFeedback(inquiryFeedback, "", null);

    const payload = {
      nombre_cliente: document.getElementById("nombre_cliente").value.trim(),
      telefono: document.getElementById("telefono").value.trim(),
      email: document.getElementById("email").value.trim() || null,
      ciudad: document.getElementById("ciudad").value.trim(),
      codigo_producto: document.getElementById("codigo_producto").value,
      cantidad: Number(document.getElementById("cantidad").value) || 1,
      mensaje: document.getElementById("mensaje").value.trim() || null
    };

    if (!payload.nombre_cliente || !payload.telefono || !payload.ciudad || !payload.codigo_producto) {
      setFeedback(
        inquiryFeedback,
        "Por favor completa los campos obligatorios marcados con *.",
        "is-error"
      );
      return;
    }

    submitInquiryBtn.disabled = true;
    submitInquiryBtn.textContent = "Registrando solicitud...";

    try {
      if (isConfigured && supabase) {
        const { error } = await supabase.from("consultas").insert([payload]);
        if (error) throw error;

        inquiryForm.reset();
        setFeedback(
          inquiryFeedback,
          `¡Gracias, ${payload.nombre_cliente}! Tu consulta quedó registrada. ${BRAND.contactName} se pondrá en contacto contigo muy pronto.`,
          "is-success"
        );
      } else {
        const waMsg = `Hola ${BRAND.contactName}, registro mi pedido desde ${BRAND.name}:\n• Nombre: ${payload.nombre_cliente}\n• Celular: ${payload.telefono}\n• Ciudad: ${payload.ciudad}\n• Producto: ${payload.codigo_producto} (Cant: ${payload.cantidad})\n• Mensaje: ${payload.mensaje || "Sin adicionales"}`;
        window.open(buildWhatsAppUrl(waMsg), "_blank", "noopener");
        setFeedback(
          inquiryFeedback,
          "Configura tus claves de Supabase en js/config.js para guardar en base de datos. Mientras tanto, abrimos tu solicitud en WhatsApp.",
          "is-success"
        );
      }
    } catch (err) {
      console.error("Error registrando consulta:", err);
      setFeedback(
        inquiryFeedback,
        `No pudimos guardar tu consulta en este momento. Escríbenos directo por WhatsApp al 956 778 238 o a ${BRAND.email}.`,
        "is-error"
      );
    } finally {
      submitInquiryBtn.disabled = false;
      submitInquiryBtn.textContent = "Enviar Consulta y Reservar";
    }
  });

    /* ------------------------------------------------------------------------
     8. ASESOR INTERACTIVO DE COLOR DE PUERTA
  ------------------------------------------------------------------------ */
  const DOOR_PROFILES = [
    {
      id: "blanco",
      name: "Blanco o Marfil",
      range: "Blanco puro, hueso, crema",
      swatchBg: "linear-gradient(160deg, #fbf9f4 0%, #e7e0d3 100%)",
      frameBg: "linear-gradient(145deg, rgba(248, 245, 238, 0.24), rgba(215, 206, 189, 0.12))",
      modelCode: "MOD-01",
      altModel: "MOD-02 (si buscas un aire más familiar y colorido)",
      preferView: "ambiente",
      advisorImage: null,
      palette: [
        { label: "Oro Champán", hex: "#dfb843" },
        { label: "Verde Esmeralda", hex: "#0f422f" },
        { label: "Rojo Baya", hex: "#a91d2b" }
      ],
      why:
        "Las puertas blancas o marfil funcionan como un lienzo de galería: permiten que el contraste del terciopelo verde esmeralda y la malla dorada de MOD-01 destaque con una elegancia limpia y luminosa. La nochebuena dorada aporta reflejos cálidos sin recargar visualmente el blanco.",
      garland:
        "Guirnalda de pino verde tradicional o ligeramente nevado con micro-luces cálidas, colocada en arco invertido (en forma de «U») bordeando todo el marco superior y los costados.",
      simpleTitle: "Look Simple (10 minutos)",
      simpleTips: [
        "Cuelga el MOD-01 centrado en la hoja para que su caída vertical estilice la puerta.",
        "Agrega una tira fina de luces LED cálidas a pilas rodeando solo el dintel superior.",
        "Coloca un tapete de fibra de coco neutro en la entrada para mantener la estética limpia."
      ],
      complexTitle: "Look Completo (Entrada de Revista)",
      complexTips: [
        "Viste el marco completo con guirnalda de pino nevado tupido, esferas doradas mate y lazos de cinta verde esmeralda.",
        "Acompaña los costados del piso con dos faroles dorados o negros con velas LED y mini pinos en maceta blanca.",
        "Remata el suelo con un felpudo navideño sobre una alfombra base de yute o cuadros verdes."
      ]
    },
    {
      id: "madera-clara",
      name: "Madera Clara",
      range: "Miel, roble, pino natural",
      swatchBg: "linear-gradient(160deg, #d7a874 0%, #a56e3d 100%)",
      frameBg: "linear-gradient(145deg, rgba(215, 168, 116, 0.3), rgba(130, 82, 40, 0.16))",
      modelCode: "MOD-02",
      altModel: "MOD-03 (para un acabado más sobrio en terciopelo)",
      preferView: "detalle",
      advisorImage: "img/asesor-madera-clara.jpg",
      palette: [
        { label: "Rojo Navidad", hex: "#b81d24" },
        { label: "Tartán Escocés", hex: "#1b4d32" },
        { label: "Dorado Campana", hex: "#d4a634" }
      ],
      why:
        "Los tonos miel y roble tienen una calidez orgánica que cobra vida al combinarse con la malla roja brillante y la cinta escocesa tartán de MOD-02. Las piñas naturales, el pino y las campanas doradas dialogan con la veta de la madera logrando una bienvenida acogedora de cabaña navideña.",
      garland:
        "Guirnalda de pino verde frondoso decorada con piñas naturales, bayas rojas y pequeños lazos de cinta tartán, fijada a lo largo del marco superior con caída ligera a los lados.",
      simpleTitle: "Look Simple (Cálido y Práctico)",
      simpleTips: [
        "Instala el MOD-02 aprovechando su doble vista para disfrutarlo tanto fuera como dentro de casa.",
        "Coloca una guirnalda sencilla de pino verde en la parte superior del marco con luces cálidas.",
        "Añade un tapete clásico con mensaje navideño en tonos rojo o negro."
      ],
      complexTitle: "Look Completo (Navidad Tradicional)",
      complexTips: [
        "Enmarca toda la puerta con guirnalda gruesa de pino, ramas de bayas rojas, bastones de caramelo y campanas doradas.",
        "Ubica a un costado una cesta rústica de mimbre con troncos decorativos, piñas y luces cálidas, o dos cipreses en maceta.",
        "Suma dos lazos escoceses en las esquinas superiores del marco para unificar el conjunto con el MOD-02."
      ]
    },
    {
      id: "madera-oscura",
      name: "Madera Oscura",
      range: "Nogal, caoba, cedro, wengué",
      swatchBg: "linear-gradient(160deg, #643924 0%, #2f170d 100%)",
      frameBg: "linear-gradient(145deg, rgba(116, 67, 42, 0.34), rgba(40, 20, 12, 0.22))",
      modelCode: "MOD-01",
      altModel: "MOD-03 (si deseas un aire clásico con terciopelo rojo)",
      preferView: "detalle",
      advisorImage: "img/asesor-madera-oscura.jpg",
      palette: [
        { label: "Dorado Escarchado", hex: "#f0cc64" },
        { label: "Champán Claro", hex: "#f7e5b4" },
        { label: "Verde Bosque", hex: "#113d2b" }
      ],
      why:
        "Las maderas oscuras como el nogal o la caoba son imponentes, pero pueden apagar adornos demasiado oscuros. MOD-01 resuelve esto con maestría: su base de malla dorada con purpurina, el trigo escarchado y la nochebuena dorada actúan como un foco de luz que hace brillar la madera con aire señorial.",
      garland:
        "Guirnalda de pino verde con toques escarchados dorados o ramitas de eucalipto dorado, iluminada con luces blanco cálido rodeando el marco.",
      simpleTitle: "Look Simple (Luz y Elegancia)",
      simpleTips: [
        "Deja que el MOD-01 sea la estrella absoluta en el centro de la puerta para resaltar el contraste dorado.",
        "Añade una guirnalda fina con luces cálidas alrededor del marco superior.",
        "Coloca un solo farol grande en tono bronce o dorado envejecido a un lado de la entrada."
      ],
      complexTitle: "Look Completo (Boutique Clásica)",
      complexTips: [
        "Arma un arco completo en el marco mezclando pino verde, varas doradas, flores nochebuena champán y esferas metálicas.",
        "Flanquea la puerta con dos maceteros oscuros con arbolitos de pino iluminados y lazos de malla dorada.",
        "Integra velas LED de distintas alturas en faroles metálicos para reflejar brillo sobre la madera."
      ]
    },
    {
      id: "negro-fierro",
      name: "Negro o Fierro",
      range: "Negro mate, fierro forjado, vidrio",
      swatchBg: "linear-gradient(160deg, #32373b 0%, #0d1012 100%)",
      frameBg: "linear-gradient(145deg, rgba(55, 62, 68, 0.34), rgba(14, 16, 18, 0.3))",
      modelCode: "MOD-03",
      altModel: "MOD-01 (para un contraste arquitectónico solo en negro y oro)",
      preferView: "ambiente",
      advisorImage: null,
      palette: [
        { label: "Terciopelo Rojo", hex: "#9b111e" },
        { label: "Follaje Oro", hex: "#d9b043" },
        { label: "Verde Pino", hex: "#14422c" }
      ],
      why:
        "Sobre puertas negras, de fierro forjado o con vidrio esmerilado iluminado desde adentro, MOD-03 logra un impacto digno de revista. El terciopelo rojo con bordes dorados aporta profundidad y lujo, mientras su cascada inferior de ramas doradas dibuja luz sobre el fondo oscuro.",
      garland:
        "Guirnalda tupida de pino verde oscuro con micro-luces cálidas intensas, piñas naturales y acentos de bayas rojas, abrazando todo el marco exterior.",
      simpleTitle: "Look Simple (Alto Contraste)",
      simpleTips: [
        "Cuelga el MOD-03 en el eje vertical del vidrio o panel negro para maximizar su caída dorada.",
        "Mantén una luz cálida encendida en el recibidor interior (si tiene vidrio) para dar efecto halo.",
        "Coloca un par de faroles negros con velas cálidas en la esquina inferior."
      ],
      complexTitle: "Look Completo (Mansión Festiva)",
      complexTips: [
        "Rodea todo el perímetro del marco con guirnalda doble de pino, esferas rojo mate, ramas doradas y luces cálidas.",
        "Añade dos columnas de pino iluminado o topiaries en macetas negras a ambos lados de la puerta.",
        "Completa con un felpudo elegante en tono carbón o coco con borde negro."
      ]
    },
    {
      id: "gris-moderno",
      name: "Gris o Acero",
      range: "Gris perla, cemento, aluminio",
      swatchBg: "linear-gradient(160deg, #989fa6 0%, #585f66 100%)",
      frameBg: "linear-gradient(145deg, rgba(152, 159, 166, 0.28), rgba(80, 87, 94, 0.16))",
      modelCode: "MOD-02",
      altModel: "MOD-01 (si prefieres mantener una línea minimalista en oro y verde)",
      preferView: "ambiente",
      advisorImage: "img/asesor-gris-acero.jpg",
      palette: [
        { label: "Rojo Brillante", hex: "#c62828" },
        { label: "Verde Tartán", hex: "#1d5236" },
        { label: "Bayas Escarchadas", hex: "#e6b8b8" }
      ],
      why:
        "Las puertas grises y metálicas —muy frecuentes en departamentos contemporáneos— tienen una base fría y sobria. MOD-02 rompe esa frialdad al instante: el rojo brillante, el tartán escocés y las bayas escarchadas aportan calidez visual y un contraste vibrante sin perder prolijidad.",
      garland:
        "Guirnalda de pino nevado o verde azulado con bayas rojas escarchadas y luces cálidas, ideal en el dintel superior o formando media luna moderna en una esquina del marco.",
      simpleTitle: "Look Simple (Departamento Moderno)",
      simpleTips: [
        "Aprovecha el diseño compacto y doble vista de MOD-02: ideal para puertas de pasillo sin ocupar espacio.",
        "Agrega una guirnalda delgada de luces micro-LED cálidas en la parte superior del marco.",
        "Complementa con un tapete limpio en gris oscuro o fibras naturales."
      ],
      complexTitle: "Look Completo (Moderno Acogedor)",
      complexTips: [
        "Coloca una guirnalda asimétrica en forma de «L» (arriba y un costado del marco) con pino nevado, bayas rojas y piñas.",
        "Incorpora un adorno de pie esbelto (como un farol metálico alto o un pequeño pino nevado en maceta gris).",
        "Agrega pequeños lazos de terciopelo rojo en la guirnalda para hacer juego con el Papá Noel del MOD-02."
      ]
    },
    {
      id: "beige-tierra",
      name: "Beige o Tierra",
      range: "Arena, topo, capuchino",
      swatchBg: "linear-gradient(160deg, #d3c2a8 0%, #947e61 100%)",
      frameBg: "linear-gradient(145deg, rgba(211, 194, 168, 0.28), rgba(132, 111, 84, 0.16))",
      modelCode: "MOD-03",
      altModel: "MOD-01 (para una armonía tono sobre tono ultra suave)",
      preferView: "detalle",
      advisorImage: "img/asesor-beige-tierra.jpg",
      palette: [
        { label: "Rojo Terciopelo", hex: "#a41623" },
        { label: "Oro Antiguo", hex: "#c99e38" },
        { label: "Verde Olivo/Pino", hex: "#234f35" }
      ],
      why:
        "Los tonos arena, topo y capuchino son suaves y acogedores; necesitan un punto focal con carácter para no verse planos. MOD-03 aporta justo esa textura rica: su cinta de terciopelo rojo con esfera mate crea contraste sofisticado, mientras la cascada dorada enlaza con los matices cálidos de tu puerta.",
      garland:
        "Guirnalda de pino natural combinada con ramas de eucalipto, piñas y follaje dorado, colocada sobre el marco superior con caída suave a ambos lados.",
      simpleTitle: "Look Simple (Armonía Natural)",
      simpleTips: [
        "Instala el MOD-03 en el centro para que su tono rojo terciopelo sea el protagonista inmediato.",
        "Añade una guirnalda orgánica de pino con piñas y luces cálidas solo en el borde superior.",
        "Usa un felpudo de yute o coco natural para mantener la calidez de los tonos tierra."
      ],
      complexTitle: "Look Completo (Elegancia Orgánica)",
      complexTips: [
        "Viste el marco en arco completo mezclando guirnalda de pino, espigas doradas, esferas rojo mate y lazos de terciopelo.",
        "Coloca en la base dos canastas tejidas o macetas de cerámica beige con mini pinos y luces micro-LED.",
        "Suma un grupo de 2 o 3 faroles de madera o dorado suave con velas cálidas para realzar el atardecer."
      ]
    }
  ];

  let activeDoorId = DOOR_PROFILES[0].id;

  function renderDoorSwatches() {
    if (!doorSwatches) return;

    doorSwatches.innerHTML = DOOR_PROFILES.map(
      (door) => `
        <button
          type="button"
          class="door-swatch-btn ${door.id === activeDoorId ? "is-active" : ""}"
          data-door="${door.id}"
          role="tab"
          aria-selected="${door.id === activeDoorId}"
        >
          <span class="door-chip" style="background: ${door.swatchBg};" aria-hidden="true"></span>
          <span class="door-swatch-name">${escapeHtml(door.name)}</span>
          <span class="door-swatch-range">${escapeHtml(door.range)}</span>
        </button>
      `
    ).join("");

    doorSwatches.querySelectorAll(".door-swatch-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeDoorId = btn.dataset.door;
        renderDoorSwatches();
        renderDoorRecommendation();
      });
    });
  }

  function renderDoorRecommendation() {
    if (!advisorStage) return;

    const door = DOOR_PROFILES.find((d) => d.id === activeDoorId) || DOOR_PROFILES[0];
    const sourceList = state.products.length > 0 ? state.products : FALLBACK_PRODUCTS;
    const product =
      sourceList.find((p) => String(p.codigo || "").trim().toUpperCase() === door.modelCode) ||
      sourceList[0];

    if (!product) return;

    const fallbackImg =
      door.preferView === "ambiente" && product.imagen_ambiente
        ? product.imagen_ambiente
        : product.imagen_detalle;

    const previewImg = door.advisorImage || fallbackImg;

    const productFullLabel = `${product.codigo} - ${product.nombre}`;
    const waText = `Hola ${BRAND.contactName}, usé el Asesor de Puertas de ${BRAND.name} para mi puerta tono ${door.name} y me encantó la recomendación del modelo ${product.codigo} (${product.nombre}). ¿Me ayudas con la reserva?`;

    advisorStage.innerHTML = `
      <div class="advisor-grid">
        <div class="advisor-preview">
          <div class="advisor-door-frame" style="background: ${door.frameBg};">
            <div class="advisor-photo-wrap">
              <span class="advisor-match-badge">Match Ideal • ${escapeHtml(product.codigo)}</span>
              <img
                src="${escapeHtml(previewImg)}"
                data-fallback="${escapeHtml(fallbackImg)}"
                class="js-advisor-img"
                alt="${escapeHtml(productFullLabel)} recomendado para puerta ${escapeHtml(door.name)}"
              />
            </div>
          </div>
          <p class="advisor-alt-note">
            <strong>También funciona muy bien:</strong> ${escapeHtml(door.altModel)}
          </p>
        </div>

        <div class="advisor-content">
          <div class="advisor-headline">
            <span class="advisor-door-tag">Puerta ${escapeHtml(door.name)} (${escapeHtml(door.range)})</span>
            <h3>Recomendado: ${escapeHtml(product.codigo)} — ${escapeHtml(product.nombre)}</h3>
          </div>

          <p class="advisor-why">${escapeHtml(door.why)}</p>

          <div class="advisor-palette-box">
            <span class="advisor-sublabel">Colores de adorno que más resaltan tu puerta</span>
            <div class="palette-chips">
              ${door.palette
                .map(
                  (c) => `
                    <span class="palette-pill">
                      <span class="palette-dot" style="background: ${c.hex};"></span>
                      ${escapeHtml(c.label)}
                    </span>
                  `
                )
                .join("")}
            </div>
          </div>

          <div class="garland-tip">
            <strong>Guirnalda y ubicación ideal:</strong> ${escapeHtml(door.garland)}
          </div>

          <div class="styling-tiers">
            <div class="tier-card">
              <span class="tier-tag">Opción 01 • Práctica</span>
              <h4>${escapeHtml(door.simpleTitle)}</h4>
              <ul class="tier-list">
                ${door.simpleTips.map((tip) => `<li>${escapeHtml(tip)}</li>`).join("")}
              </ul>
            </div>

            <div class="tier-card is-luxury">
              <span class="tier-tag">Opción 02 • Impacto Total</span>
              <h4>${escapeHtml(door.complexTitle)}</h4>
              <ul class="tier-list">
                ${door.complexTips.map((tip) => `<li>${escapeHtml(tip)}</li>`).join("")}
              </ul>
            </div>
          </div>

          <div class="advisor-actions">
            <button type="button" class="btn btn-gold js-advisor-reserve" data-code="${escapeHtml(productFullLabel)}">
              Reservar ${escapeHtml(product.codigo)}
            </button>
            <a href="${buildWhatsAppUrl(waText)}" target="_blank" rel="noopener" class="btn btn-outline-gold">
              Consultar por WhatsApp
            </a>
            <button type="button" class="btn-ghost js-advisor-goto" data-code="${escapeHtml(product.codigo)}">
              Ver ficha en catálogo
            </button>
          </div>
        </div>
      </div>
    `;

    // Si aún no existe la foto dedicada del asesor, usa la foto del catálogo automáticamente
    const advisorImgEl = advisorStage.querySelector(".js-advisor-img");
    advisorImgEl?.addEventListener(
      "error",
      () => {
        const fb = advisorImgEl.dataset.fallback;
        if (fb && advisorImgEl.getAttribute("src") !== fb) {
          advisorImgEl.src = fb;
        }
      },
      { once: true }
    );

    // Reinicia suavemente la transición al elegir otro color de puerta
    advisorStage.style.animation = "none";
    void advisorStage.offsetWidth;
    advisorStage.style.animation = "";

    advisorStage.querySelector(".js-advisor-reserve")?.addEventListener("click", (e) => {
      const value = e.currentTarget.dataset.code;
      if (productSelect) productSelect.value = value;
      document.getElementById("consultas")?.scrollIntoView({ behavior: "smooth" });
      setTimeout(() => document.getElementById("nombre_cliente")?.focus(), 550);
    });

    advisorStage.querySelector(".js-advisor-goto")?.addEventListener("click", (e) => {
      scrollToProductCard(e.currentTarget.dataset.code);
    });
  }

  function initDoorAdvisor() {
    renderDoorSwatches();
    renderDoorRecommendation();
  }

  // Inicialización general
  initIntroReveal();
  initGoldDust();
  initNavigation();
  initBouquetSwipe();
  initDoorAdvisor();
  loadProducts();
});

