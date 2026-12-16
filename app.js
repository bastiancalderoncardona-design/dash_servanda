document.addEventListener('DOMContentLoaded', () => {
  // 1. Menú
  const menuToggle = document.getElementById('menuToggle');
  const navLinks = document.getElementById('navLinks');

  if (menuToggle && navLinks) {
    menuToggle.addEventListener('click', () => {
      menuToggle.classList.toggle('active');
      navLinks.classList.toggle('active');
    });
  }

  // 2. Carrusel principal
  const slides = document.querySelectorAll('.main-slide');
  const dots = document.querySelectorAll('.dot');
  const pauseBtn = document.getElementById('pauseBtn');
  const mobileCaption = document.getElementById('mobileSlideCaption');

  if (slides.length > 0) {
    let currentSlide = 0;
    let isPlaying = true;
    let slideInterval = setInterval(nextSlide, 5500);

    function syncMobileCaption(index) {
      if (!mobileCaption) return;
      const activeSlide = slides[index];
      const cat = activeSlide.querySelector('.slide-category')?.textContent || '';
      const title = activeSlide.querySelector('h2')?.textContent || '';
      const desc = activeSlide.querySelector('p')?.textContent || '';
      const link = activeSlide.querySelector('.slide-link');
      const href = link ? link.getAttribute('href') : '#';
      const linkText = link ? link.textContent : 'LEER MÁS';

      mobileCaption.innerHTML = `
        <span class="m-cat">${cat}</span>
        <h2>${title}</h2>
        <p>${desc}</p>
        <a href="${href}">${linkText}</a>
      `;
    }

    function showSlide(index) {
      slides[currentSlide].classList.remove('active');
      if (dots[currentSlide]) dots[currentSlide].classList.remove('active');

      currentSlide = (index + slides.length) % slides.length;

      slides[currentSlide].classList.add('active');
      if (dots[currentSlide]) dots[currentSlide].classList.add('active');
      syncMobileCaption(currentSlide);
    }

    function nextSlide() {
      showSlide(currentSlide + 1);
    }

    function resetInterval() {
      if (isPlaying) {
        clearInterval(slideInterval);
        slideInterval = setInterval(nextSlide, 5500);
      }
    }

    dots.forEach((dot) => {
      dot.addEventListener('click', () => {
        showSlide(Number(dot.dataset.index));
        resetInterval();
      });
    });

    if (pauseBtn) {
      pauseBtn.addEventListener('click', () => {
        isPlaying = !isPlaying;
        if (isPlaying) {
          slideInterval = setInterval(nextSlide, 5500);
          pauseBtn.innerHTML =
            '<svg viewBox="0 0 24 24" width="14" height="14"><rect x="5" y="4" width="4" height="16"/><rect x="15" y="4" width="4" height="16"/></svg>';
          pauseBtn.setAttribute('aria-label', 'Pausar carrusel');
        } else {
          clearInterval(slideInterval);
          pauseBtn.innerHTML =
            '<svg viewBox="0 0 24 24" width="14" height="14"><polygon points="5,3 19,12 5,21"/></svg>';
          pauseBtn.setAttribute('aria-label', 'Reanudar carrusel');
        }
      });
    }
    syncMobileCaption(0);
  }

  // 3. felchas segundo carrusel
  const verticalWrapper = document.getElementById('verticalWrapper');
  const prevServiceBtn = document.getElementById('prevService');
  const nextServiceBtn = document.getElementById('nextService');

  if (verticalWrapper && prevServiceBtn && nextServiceBtn) {
    prevServiceBtn.addEventListener('click', () => {
      verticalWrapper.scrollBy({ left: -334, behavior: 'smooth' });
    });
    nextServiceBtn.addEventListener('click', () => {
      verticalWrapper.scrollBy({ left: 334, behavior: 'smooth' });
    });
  }
});