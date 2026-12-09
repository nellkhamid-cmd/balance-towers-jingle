(() => {
  "use strict";
  const $ = (s, c) => (c || document).querySelector(s);
  const $$ = (s, c) => Array.from((c || document).querySelectorAll(s));

  /* ---------- Мягкое появление при прокрутке ---------- */
  const items = $$("[data-fade]");
  // небольшая задержка по порядку внутри одного родителя: карточки и пункты идут друг за другом
  items.forEach(el => {
    const sibs = Array.from(el.parentElement.children).filter(n => n.hasAttribute("data-fade"));
    el.style.setProperty("--d", Math.min(sibs.indexOf(el), 5));
  });
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.classList.add("is-in");
      io.unobserve(e.target);
    }), { rootMargin: "0px 0px -8% 0px" });
    items.forEach(el => io.observe(el));
  } else {
    items.forEach(el => el.classList.add("is-in"));
  }

  const bar=$('#bar'), dock=$('#dock');
  const nav=()=>{
    const past=$('.hero').getBoundingClientRect().bottom<=64;
    bar.classList.toggle('is-on',past);
    bar.inert=!past;
    const show=$('.hero').getBoundingClientRect().bottom<=0 && $('#quiz').getBoundingClientRect().top>innerHeight;
    dock.classList.toggle('is-on',show);
    dock.inert=!show;
  };
  addEventListener('scroll',nav,{passive:true});addEventListener('resize',nav);nav();

  /* ---------- Видео: само стартует без звука, когда блок на экране; на телефоне лёгкая версия ---------- */
  const video=$('#video'),calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(video&&!calm&&'IntersectionObserver' in window){
    video.muted=true; // без этого браузеры не дают автозапуск
    const load=()=>{if(!video.src){video.src=Math.min(innerWidth,innerHeight)<800?video.dataset.srcSd:video.dataset.srcHd;video.preload='auto'}};
    // начинаем грузить заранее, за экран до блока
    new IntersectionObserver((e,o)=>{if(e[0].isIntersecting){load();o.disconnect()}},{rootMargin:'100% 0px'}).observe(video);
    // играем, пока видно, и ставим на паузу, когда ушли
    new IntersectionObserver(e=>{
      if(e[0].isIntersecting){load();video.play().catch(()=>{})}else video.pause();
    },{threshold:.25}).observe(video);
  }
})();
