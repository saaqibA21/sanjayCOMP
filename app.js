(() => {
  const TOTAL_FRAMES = 120;
  const heroStage = document.getElementById('hero-stage');
  const videoFrame = document.getElementById('videoFrame');
  const heroVideo = document.getElementById('heroVideo');
  const scrollCanvas = document.getElementById('scrollCanvas');
  const ctx = scrollCanvas.getContext('2d');
  const heroIntro = document.getElementById('heroIntro');
  const scrollCue = document.getElementById('scrollCue');
  const progressFill = document.getElementById('progressFill');
  const progressPct = document.getElementById('progressPct');
  const modeToggle = document.getElementById('modeToggle');
  const modeLabel = document.getElementById('modeLabel');
  const siteHeader = document.getElementById('siteHeader');
  const storyCards = Array.from(document.querySelectorAll('.story-card'));

  let scrollScrubEnabled = true;
  let userHasScrolled = false;
  let targetProgress = 0;
  let currentProgress = 0;
  let lastDrawnFrame = -1;

  // Preload WebP frame sequence for 60fps zero-lag scroll scrubbing
  const frames = new Array(TOTAL_FRAMES);
  let loadedCount = 0;

  function preloadFrames() {
    for (let i = 0; i < TOTAL_FRAMES; i++) {
      const img = new Image();
      const idxStr = String(i).padStart(3, '0');
      img.src = `assets/frames/f_${idxStr}.webp`;
      img.onload = () => {
        loadedCount++;
        frames[i] = img;
      };
    }
  }
  preloadFrames();

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function drawCoverImage(context, img, canvasW, canvasH) {
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const canvasRatio = canvasW / canvasH;
    let drawW, drawH, offsetX, offsetY;

    if (canvasRatio > imgRatio) {
      drawW = canvasW;
      drawH = canvasW / imgRatio;
      offsetX = 0;
      offsetY = (canvasH - drawH) * 0.5;
    } else {
      drawH = canvasH;
      drawW = canvasH * imgRatio;
      offsetX = (canvasW - drawW) * 0.5;
      offsetY = 0;
    }
    context.drawImage(img, offsetX, offsetY, drawW, drawH);
  }

  function resizeCanvas() {
    const rect = videoFrame.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (scrollCanvas.width !== w || scrollCanvas.height !== h) {
      scrollCanvas.width = w;
      scrollCanvas.height = h;
      lastDrawnFrame = -1;
    }
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  function updateScrollTargets() {
    const scrollY = window.scrollY || window.pageYOffset;
    if (scrollY > 14) {
      userHasScrolled = true;
    }

    if (scrollY > 40) {
      siteHeader.classList.add('scrolled');
    } else {
      siteHeader.classList.remove('scrolled');
    }

    const rect = heroStage.getBoundingClientRect();
    const scrollableDist = Math.max(1, heroStage.offsetHeight - window.innerHeight);
    targetProgress = clamp(-rect.top / scrollableDist, 0, 1);
  }

  window.addEventListener('scroll', updateScrollTargets, { passive: true });
  updateScrollTargets();

  modeToggle.addEventListener('click', () => {
    scrollScrubEnabled = !scrollScrubEnabled;
    if (scrollScrubEnabled) {
      modeLabel.textContent = 'Scroll Scrub Active';
      modeToggle.querySelector('.mode-dot').style.background = '#3dd68c';
    } else {
      modeLabel.textContent = 'Auto-Play Loop';
      modeToggle.querySelector('.mode-dot').style.background = '#f3c18a';
      scrollCanvas.classList.remove('active');
      heroVideo.play().catch(() => {});
    }
  });

  function renderLoop() {
    currentProgress += (targetProgress - currentProgress) * 0.14;
    if (Math.abs(targetProgress - currentProgress) < 0.0004) {
      currentProgress = targetProgress;
    }

    // 1. Update architectural viewport morph & intro fade on scroll
    const introOpacity = clamp(1 - currentProgress / 0.2, 0, 1);
    heroIntro.style.opacity = introOpacity.toFixed(3);
    heroIntro.style.transform = `translateY(calc(-50% - ${(currentProgress * 90).toFixed(1)}px))`;
    heroIntro.style.pointerEvents = introOpacity > 0.15 ? 'auto' : 'none';

    scrollCue.style.opacity = clamp(1 - currentProgress / 0.08, 0, 1).toFixed(3);

    // Subtle inset & rounded corner reveal in the final 30% of the stage
    const exitT = clamp((currentProgress - 0.7) / 0.3, 0, 1);
    const scale = 1 - exitT * 0.065;
    const radius = exitT * 24;
    videoFrame.style.transform = `scale(${scale.toFixed(4)})`;
    videoFrame.style.borderRadius = `${radius.toFixed(1)}px`;

    // 2. Story beats visibility
    storyCards.forEach((card) => {
      const start = parseFloat(card.dataset.start);
      const end = parseFloat(card.dataset.end);
      const isVisible = currentProgress >= start && currentProgress <= end;
      card.classList.toggle('active', isVisible);
    });

    // 3. Telemetry progress bar
    const pct = Math.round(currentProgress * 100);
    progressFill.style.width = `${pct}%`;
    progressPct.textContent = `${String(pct).padStart(2, '0')}%`;

    // 4. Video playback on open vs frame-accurate scroll scrubbing
    if (scrollScrubEnabled && userHasScrolled && (window.scrollY > 4 || currentProgress > 0.002)) {
      const frameIdx = clamp(Math.round(currentProgress * (TOTAL_FRAMES - 1)), 0, TOTAL_FRAMES - 1);
      const img = frames[frameIdx];

      if (img && img.complete && img.naturalWidth > 0) {
        if (!heroVideo.paused) {
          heroVideo.pause();
        }
        scrollCanvas.classList.add('active');
        if (frameIdx !== lastDrawnFrame) {
          drawCoverImage(ctx, img, scrollCanvas.width, scrollCanvas.height);
          lastDrawnFrame = frameIdx;
        }
      } else if (heroVideo.readyState >= 2 && heroVideo.duration) {
        if (!heroVideo.paused) heroVideo.pause();
        scrollCanvas.classList.remove('active');
        const targetTime = currentProgress * heroVideo.duration;
        if (Math.abs(heroVideo.currentTime - targetTime) > 0.04) {
          heroVideo.currentTime = targetTime;
        }
      }
    } else if (!scrollScrubEnabled || (!userHasScrolled && window.scrollY <= 4)) {
      scrollCanvas.classList.remove('active');
      if (heroVideo.paused) {
        heroVideo.play().catch(() => {});
      }
    }

    requestAnimationFrame(renderLoop);
  }

  requestAnimationFrame(renderLoop);

  // =========================================================
  // Mobile Navigation Drawer
  // =========================================================
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const mobileDrawer = document.getElementById('mobileDrawer');

  mobileMenuBtn.addEventListener('click', () => {
    const isOpen = mobileDrawer.classList.toggle('open');
    mobileMenuBtn.setAttribute('aria-expanded', String(isOpen));
    mobileDrawer.setAttribute('aria-hidden', String(!isOpen));
  });

  mobileDrawer.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      mobileDrawer.classList.remove('open');
      mobileMenuBtn.setAttribute('aria-expanded', 'false');
      mobileDrawer.setAttribute('aria-hidden', 'true');
    });
  });

  // =========================================================
  // Scroll Reveal Animations
  // =========================================================
  const revealEls = document.querySelectorAll('.reveal');
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12 }
  );
  revealEls.forEach((el) => observer.observe(el));

  // =========================================================
  // 7 Units Region Filter & Copy Address
  // =========================================================
  const filterBtns = document.querySelectorAll('.filter-btn');
  const unitCards = document.querySelectorAll('.unit-card');

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      filterBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const region = btn.dataset.filter;
      unitCards.forEach((card) => {
        const match = region === 'all' || card.dataset.region === region;
        card.classList.toggle('hidden', !match);
      });
    });
  });

  document.querySelectorAll('.copy-addr-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const addr = btn.dataset.address;
      const original = btn.textContent;
      try {
        await navigator.clipboard.writeText(addr);
        btn.textContent = 'Address Copied ✓';
      } catch {
        btn.textContent = 'Copied';
      }
      setTimeout(() => {
        btn.textContent = original;
      }, 1800);
    });
  });

  // =========================================================
  // Material Card Quick-Select & RFQ Form
  // =========================================================
  const materialChips = document.querySelectorAll('#materialChips .chip');
  const selectedMaterials = new Set();

  function setChipSelected(mat, forceSelect = null) {
    materialChips.forEach((chip) => {
      if (chip.dataset.mat === mat) {
        const next = forceSelect !== null ? forceSelect : !chip.classList.contains('selected');
        chip.classList.toggle('selected', next);
        if (next) selectedMaterials.add(mat);
        else selectedMaterials.delete(mat);
      }
    });
  }

  materialChips.forEach((chip) => {
    chip.addEventListener('click', () => setChipSelected(chip.dataset.mat));
  });

  document.querySelectorAll('[data-select-material]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mat = btn.dataset.selectMaterial;
      setChipSelected(mat, true);
      document.getElementById('contact').scrollIntoView({ behavior: 'smooth' });
    });
  });

  const rfqForm = document.getElementById('rfqForm');
  const formFeedback = document.getElementById('formFeedback');
  const copyRfqBtn = document.getElementById('copyRfqBtn');

  function buildInquirySummary() {
    const company = document.getElementById('rfqCompany').value.trim() || 'Not specified';
    const contact = document.getElementById('rfqContact').value.trim() || 'Not specified';
    const unit = document.getElementById('rfqUnit').value;
    const notes = document.getElementById('rfqNotes').value.trim() || 'Standard inquiry';
    const mats = selectedMaterials.size > 0 ? Array.from(selectedMaterials).join(', ') : 'General Packaging Solutions';

    return (
      `To: D. Rathakrishnan (Managing Director), Excel Industrial Packagings Pvt. Ltd.\n` +
      `Company / Name: ${company}\n` +
      `Contact: ${contact}\n` +
      `Materials Needed: ${mats}\n` +
      `Preferred Unit: ${unit}\n` +
      `Requirements / Notes: ${notes}`
    );
  }

  rfqForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const company = document.getElementById('rfqCompany').value.trim();
    const contact = document.getElementById('rfqContact').value.trim();
    if (!company || !contact) {
      formFeedback.style.color = '#b91c1c';
      formFeedback.textContent = 'Please provide your name/company and contact details.';
      return;
    }

    const summary = buildInquirySummary();
    const subject = encodeURIComponent(`Packaging RFQ from ${company} — Excel Industrial Packagings`);
    const body = encodeURIComponent(summary);
    formFeedback.style.color = '#166534';
    formFeedback.textContent = 'Opening your email client to send RFQ to rk@excelpackagings.com...';
    window.location.href = `mailto:rk@excelpackagings.com?subject=${subject}&body=${body}`;
  });

  copyRfqBtn.addEventListener('click', async () => {
    const summary = buildInquirySummary();
    try {
      await navigator.clipboard.writeText(summary);
      formFeedback.style.color = '#166534';
      formFeedback.textContent = 'RFQ summary copied to clipboard! You can paste it into WhatsApp or email (+91 94449 03537 / rk@excelpackagings.com).';
    } catch {
      formFeedback.style.color = '#166534';
      formFeedback.textContent = 'Ready to send to rk@excelpackagings.com or +91 94449 03537.';
    }
  });
})();
