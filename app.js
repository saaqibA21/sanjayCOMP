(() => {
  const TOTAL_FRAMES = 120;
  const heroStage = document.getElementById('hero-stage');
  const videoFrame = document.getElementById('videoFrame');
  const heroVideo = document.getElementById('heroVideo');
  const scrollCanvas = document.getElementById('scrollCanvas');
  const ctx = scrollCanvas.getContext('2d');
  const heroIntro = document.getElementById('heroIntro');
  const scrollCue = document.getElementById('scrollCue');
  const siteHeader = document.getElementById('siteHeader');
  const storyCards = Array.from(document.querySelectorAll('.story-card'));

  let userHasScrolled = false;
  let targetProgress = 0;
  let currentProgress = 0;
  let lastDrawnFrame = -1;

  // Preload WebP frame sequence for 60fps zero-lag scroll scrubbing
  const frames = new Array(TOTAL_FRAMES);

  function preloadFrames() {
    for (let i = 0; i < TOTAL_FRAMES; i++) {
      const img = new Image();
      const idxStr = String(i).padStart(3, '0');
      img.src = `assets/frames/f_${idxStr}.webp`;
      img.onload = () => {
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

  function renderLoop() {
    currentProgress += (targetProgress - currentProgress) * 0.14;
    if (Math.abs(targetProgress - currentProgress) < 0.0004) {
      currentProgress = targetProgress;
    }

    // Intro text fades cleanly before the first story caption enters
    const introOpacity = clamp(1 - currentProgress / 0.18, 0, 1);
    heroIntro.style.opacity = introOpacity.toFixed(3);
    heroIntro.style.transform = `translateY(calc(-50% - ${(currentProgress * 80).toFixed(1)}px))`;
    heroIntro.style.pointerEvents = introOpacity > 0.15 ? 'auto' : 'none';

    scrollCue.style.opacity = clamp(1 - currentProgress / 0.08, 0, 1).toFixed(3);

    // Subtle architectural inset as the hero stage concludes
    const exitT = clamp((currentProgress - 0.72) / 0.28, 0, 1);
    const scale = 1 - exitT * 0.05;
    const radius = exitT * 18;
    videoFrame.style.transform = `scale(${scale.toFixed(4)})`;
    videoFrame.style.borderRadius = `${radius.toFixed(1)}px`;

    // Story captions
    storyCards.forEach((card) => {
      const start = parseFloat(card.dataset.start);
      const end = parseFloat(card.dataset.end);
      const isVisible = currentProgress >= start && currentProgress <= end;
      card.classList.toggle('active', isVisible);
    });

    // Video playback on open vs frame-accurate scroll scrubbing
    if (userHasScrolled && (window.scrollY > 4 || currentProgress > 0.002)) {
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
    } else if (!userHasScrolled && window.scrollY <= 4) {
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
    { threshold: 0.1 }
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
        btn.textContent = 'Address Copied';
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
  const materialCheckboxes = Array.from(document.querySelectorAll('#materialOptions input[type="checkbox"]'));

  document.querySelectorAll('[data-select-material]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mat = btn.dataset.selectMaterial;
      materialCheckboxes.forEach((cb) => {
        if (cb.value === mat) cb.checked = true;
      });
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
    const chosen = materialCheckboxes.filter((cb) => cb.checked).map((cb) => cb.value);
    const mats = chosen.length > 0 ? chosen.join(', ') : 'General Packaging Solutions';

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
      formFeedback.textContent = 'Please provide your name or company and contact details.';
      return;
    }

    const summary = buildInquirySummary();
    const subject = encodeURIComponent(`Packaging Inquiry from ${company} - Excel Industrial Packagings`);
    const body = encodeURIComponent(summary);
    formFeedback.style.color = '#166534';
    formFeedback.textContent = 'Opening your email client to send inquiry to rk@excelpackagings.com.';
    window.location.href = `mailto:rk@excelpackagings.com?subject=${subject}&body=${body}`;
  });

  copyRfqBtn.addEventListener('click', async () => {
    const summary = buildInquirySummary();
    try {
      await navigator.clipboard.writeText(summary);
      formFeedback.style.color = '#166534';
      formFeedback.textContent = 'Inquiry summary copied. You can send it via email to rk@excelpackagings.com or call +91 94449 03537.';
    } catch {
      formFeedback.style.color = '#166534';
      formFeedback.textContent = 'Ready to send to rk@excelpackagings.com or +91 94449 03537.';
    }
  });
})();
