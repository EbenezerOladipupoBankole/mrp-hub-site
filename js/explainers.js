/*
 * Animated explainer clips, built from HTML and CSS (no video files needed).
 * Each explainer is a list of timed scenes. Elements inside a scene animate
 * with the a-* classes in style.css; style="--d:1.2s" delays an element.
 *
 *   HubExplainers.mount(element, 'equation')   puts a player in `element`
 *   HubExplainers.forWeek(n)                   the explainer key for week n
 */
(function () {
  'use strict';

  var EXPLAINERS = {
    equation: {
      title: 'The accounting equation', week: 1,
      scenes: [
        { dur: 4, caption: 'A 30-second explainer from Week 1.',
          html: '<div class="x-title"><div class="x-eyebrow a-up">Week 1 explainer</div><h3 class="a-up" style="--d:.3s">The accounting equation</h3><p class="a-up" style="--d:.8s">in 30 seconds</p></div>' },
        { dur: 6, caption: 'Everything a business owns is an asset.',
          html: '<div class="x-head a-up">What the business owns</div><div class="x-row">' +
            '<div class="x-card a-pop" style="--d:.4s"><span class="x-ico">&#128181;</span>Cash<b>$5,000</b></div>' +
            '<div class="x-card a-pop" style="--d:1.4s"><span class="x-ico">&#128666;</span>Delivery van<b>$15,000</b></div></div>' +
            '<div class="x-total a-up" style="--d:2.8s">Assets = <b>$20,000</b></div>' },
        { dur: 7, caption: 'Those assets were paid for by lenders (liabilities) or by the owner (equity).',
          html: '<div class="x-head a-up">Who paid for them</div><div class="x-row">' +
            '<div class="x-card liab a-left" style="--d:.5s"><span class="x-ico">&#127974;</span>Bank loan<b>$12,000</b><small>Liability</small></div>' +
            '<div class="x-card eq a-right" style="--d:2s"><span class="x-ico">&#128100;</span>Owner’s money<b>$8,000</b><small>Equity</small></div></div>' },
        { dur: 7, caption: 'The two sides always balance.',
          html: '<div class="x-scale"><div class="x-post"></div><div class="x-beam a-tilt" style="--d:.3s">' +
            '<div class="x-pan left"><b>Assets</b>$20,000</div><div class="x-pan right"><b>Liabilities + Equity</b>$12,000 + $8,000</div></div></div>' +
            '<div class="x-equals a-pop" style="--d:3.6s">Balanced &#10003;</div>' },
        { dur: 6, caption: 'Every transaction keeps the equation in balance.',
          html: '<div class="x-head a-up">Buy $1,000 of supplies with cash</div><div class="x-row">' +
            '<div class="x-card a-up" style="--d:.6s">Cash<b><s class="a-strike" style="--d:1.6s">$5,000</s> <span class="a-up" style="--d:2s">$4,000</span></b></div>' +
            '<div class="x-card a-up" style="--d:2.4s">Supplies<b class="up">+ $1,000</b></div></div>' +
            '<div class="x-total a-up" style="--d:3.6s">Assets still <b>$20,000</b> &#10003;</div>' },
        { dur: 4, caption: 'Learn more in Week 1.',
          html: '<div class="x-title"><h3 class="a-pop">Assets = Liabilities + Equity</h3><p class="a-up" style="--d:.8s">Open Week 1 to learn more</p></div>' }
      ]
    },

    debits: {
      title: 'Debits and credits', week: 3,
      scenes: [
        { dur: 4, caption: 'A 30-second explainer from Week 3.',
          html: '<div class="x-title"><div class="x-eyebrow a-up">Week 3 explainer</div><h3 class="a-up" style="--d:.3s">Debits and credits</h3><p class="a-up" style="--d:.8s">in 30 seconds</p></div>' },
        { dur: 7, caption: 'Every account has two sides: debit on the left, credit on the right.',
          html: '<div class="x-t big a-pop" style="--d:.3s"><div class="x-t-name">Cash</div><div class="x-t-l"><span class="a-left" style="--d:1.3s">Debit<br><small>(left)</small></span></div><div class="x-t-r"><span class="a-right" style="--d:2.3s">Credit<br><small>(right)</small></span></div></div>' },
        { dur: 7, caption: 'Which side makes an account go up depends on its type.',
          html: '<div class="x-rules"><div class="x-rule a-left" style="--d:.4s"><b>DEBIT</b> increases<br>Assets &middot; Expenses</div><div class="x-rule cr a-right" style="--d:2s"><b>CREDIT</b> increases<br>Liabilities &middot; Equity &middot; Revenue</div></div>' },
        { dur: 8, caption: 'Buy equipment for $500 cash: Equipment goes up (debit), Cash goes down (credit).',
          html: '<div class="x-head a-up">Buy equipment for $500 cash</div><div class="x-row">' +
            '<div class="x-t a-up" style="--d:.5s"><div class="x-t-name">Equipment</div><div class="x-t-l"><span class="x-amt a-drop" style="--d:1.6s">$500</span></div><div class="x-t-r"></div></div>' +
            '<div class="x-t a-up" style="--d:.8s"><div class="x-t-name">Cash</div><div class="x-t-l"></div><div class="x-t-r"><span class="x-amt cr a-drop" style="--d:3.2s">$500</span></div></div></div>' },
        { dur: 5, caption: 'Total debits always equal total credits.',
          html: '<div class="x-title"><h3 class="a-pop">Debits $500 = Credits $500</h3><p class="x-check a-pop" style="--d:1s">&#10003;</p></div>' },
        { dur: 3, caption: 'Learn more in Week 3.',
          html: '<div class="x-title"><h3 class="a-pop">Left = debit &nbsp;&middot;&nbsp; Right = credit</h3><p class="a-up" style="--d:.6s">Open Week 3 to practise</p></div>' }
      ]
    },

    cycle: {
      title: 'The accounting cycle', week: 8,
      scenes: [
        { dur: 3, caption: 'A 30-second explainer from Week 8.',
          html: '<div class="x-title"><div class="x-eyebrow a-up">Week 8 explainer</div><h3 class="a-up" style="--d:.3s">The accounting cycle</h3><p class="a-up" style="--d:.8s">seven steps, every period</p></div>' },
        { dur: 21, caption: 'Seven steps, repeated every accounting period.', html: cycleScene() },
        { dur: 4, caption: 'Then it starts again next period.',
          html: '<div class="x-title"><h3 class="a-pop">&#8635; Repeat every month</h3><p class="a-up" style="--d:.7s">Analyse &rarr; Journalise &rarr; Post &rarr; Trial balance &rarr; Adjust &rarr; Statements &rarr; Close</p></div>' },
        { dur: 3, caption: 'Learn more in Week 8.',
          html: '<div class="x-title"><h3 class="a-pop">The accounting cycle</h3><p class="a-up" style="--d:.6s">Open Week 8 to learn more</p></div>' }
      ]
    }
  };

  function cycleScene() {
    var steps = ['Analyse transactions', 'Journalise', 'Post to the ledger', 'Trial balance', 'Adjusting entries', 'Financial statements', 'Close the books'];
    var desc = ['Read the source document and decide which accounts change.', 'Write the debits and credits in the journal, in date order.', 'Move each amount to its account in the general ledger.', 'List every balance and check debits equal credits.', 'Record accruals, deferrals and depreciation.', 'Prepare the income statement and balance sheet.', 'Reset revenue and expenses to zero for the next period.'];
    var step = 2.8, html = '<div class="x-ring">';
    steps.forEach(function (s, i) {
      var ang = -90 + i * (360 / steps.length);
      html += '<div class="x-node a-light" style="--d:' + (0.6 + i * step) + 's;--a:' + ang + 'deg"><span>' + (i + 1) + '</span>' + s + '</div>';
    });
    html += '<div class="x-center">';
    desc.forEach(function (d, i) {
      html += '<div class="a-flash" style="--d:' + (0.6 + i * step) + 's;--len:' + (i === desc.length - 1 ? 20 : step) + 's"><b>' + (i + 1) + '. ' + steps[i] + '</b><br>' + d + '</div>';
    });
    return html + '</div></div>';
  }

  function fmt(t) { t = Math.max(0, Math.floor(t)); return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); }

  function mount(el, key) {
    var ex = EXPLAINERS[key]; if (!el || !ex) return null;
    if (el._clip) el._clip.destroy();
    var total = ex.scenes.reduce(function (t, s) { return t + s.dur; }, 0);
    el.innerHTML =
      '<div class="clip paused" role="region" aria-label="Animated explainer: ' + ex.title + '">' +
        '<div class="clip-stage"><div class="clip-scene"></div>' +
          '<button class="clip-cover" type="button" aria-label="Play explainer: ' + ex.title + '"><span class="clip-big">&#9654;</span><span>' + ex.title + ' &middot; ' + Math.round(total) + ' seconds</span></button></div>' +
        '<div class="clip-caption" aria-live="polite"></div>' +
        '<div class="clip-controls"><button type="button" class="clip-play" aria-label="Play">&#9654;</button>' +
          '<div class="clip-bar" role="slider" aria-label="Position" aria-valuemin="0" aria-valuemax="' + Math.round(total) + '" tabindex="0"><span></span></div>' +
          '<span class="clip-time">0:00 / ' + fmt(total) + '</span><button type="button" class="clip-replay" aria-label="Replay">&#8635;</button></div>' +
      '</div>';
    var root = el.firstChild, sceneEl = root.querySelector('.clip-scene'), cap = root.querySelector('.clip-caption');
    var bar = root.querySelector('.clip-bar'), fill = bar.firstChild, time = root.querySelector('.clip-time'), playBtn = root.querySelector('.clip-play');
    var t = 0, playing = false, last = 0, raf = 0, idx = -1;

    function sceneAt(tt) { var acc = 0; for (var i = 0; i < ex.scenes.length; i++) { if (tt < acc + ex.scenes[i].dur || i === ex.scenes.length - 1) return { i: i, start: acc }; acc += ex.scenes[i].dur; } }
    function render(force) {
      var s = sceneAt(Math.min(t, total - 0.001));
      if (s.i !== idx || force) {
        idx = s.i;
        sceneEl.innerHTML = '<div class="x-scene">' + ex.scenes[s.i].html + '</div>';
        cap.textContent = ex.scenes[s.i].caption;
        // Start the scene's CSS animations part-way through when seeking or resuming.
        sceneEl.firstChild.style.setProperty('--seek', (t - s.start).toFixed(2) + 's');
      }
      fill.style.width = (100 * t / total) + '%';
      bar.setAttribute('aria-valuenow', Math.round(t));
      time.textContent = fmt(t) + ' / ' + fmt(total);
    }
    function frame(now) {
      if (!playing) return;
      t += (now - last) / 1000; last = now;
      if (t >= total) { t = total; render(); pause(); root.classList.add('ended'); return; }
      render(); raf = requestAnimationFrame(frame);
    }
    function play() {
      if (t >= total) { t = 0; idx = -1; }
      root.classList.remove('paused', 'ended', 'fresh');
      playing = true; playBtn.innerHTML = '&#10074;&#10074;'; playBtn.setAttribute('aria-label', 'Pause');
      render(true); last = performance.now(); raf = requestAnimationFrame(frame);
    }
    function pause() {
      playing = false; cancelAnimationFrame(raf); root.classList.add('paused');
      playBtn.innerHTML = '&#9654;'; playBtn.setAttribute('aria-label', 'Play');
    }
    function seek(tt) { t = Math.max(0, Math.min(total - 0.05, tt)); root.classList.remove('fresh', 'ended'); render(true); if (playing) last = performance.now(); }

    root.classList.add('fresh');
    render(true);
    root.querySelector('.clip-cover').onclick = play;
    playBtn.onclick = function () { playing ? pause() : play(); };
    root.querySelector('.clip-replay').onclick = function () { t = 0; idx = -1; play(); };
    bar.onclick = function (e) { var r = bar.getBoundingClientRect(); seek(total * (e.clientX - r.left) / r.width); };
    bar.onkeydown = function (e) {
      if (e.key === 'ArrowRight') { seek(t + 3); e.preventDefault(); }
      if (e.key === 'ArrowLeft') { seek(t - 3); e.preventDefault(); }
    };
    root.querySelector('.clip-stage').addEventListener('click', function (e) { if (!e.target.closest('.clip-cover') && !root.classList.contains('fresh')) playBtn.click(); });

    var api = { play: play, pause: pause, destroy: function () { pause(); el._clip = null; } };
    el._clip = api;
    return api;
  }

  var WEEKS = {};
  Object.keys(EXPLAINERS).forEach(function (k) { WEEKS[EXPLAINERS[k].week] = k; });

  window.HubExplainers = {
    list: EXPLAINERS,
    mount: mount,
    forWeek: function (n) { return WEEKS[n] || null; }
  };
})();
