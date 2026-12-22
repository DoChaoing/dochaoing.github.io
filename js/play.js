(() => {
  const root = document.querySelector('.bench');
  if (!root || typeof ChaoBench === 'undefined') return;
  const bench = ChaoBench;
  const scenarios = {
    agent: {
      fields: [['步数上限',2,1,4,' 步'],['每步查询',3,1,4,' 次'],['模型脚本',1,['持续查询','第 3 步交卷']]],
      play(limit, width, finish) {
        const {events, lookups, state} = bench.agent(limit,width,finish);
        const done = state === 'success';
        const other = bench.agent(limit === 4 ? 3 : limit+1, width, finish);
        const chart = events.map((event,i) => {
          const query = event === 'lookup';
          const label = query ? `查询 × ${width}` : (done ? '交卷' : '兜底');
          return `<div class="node ${query ? '' : 'end'}"><small>0${i+1}</small>
            <div>${'<i></i>'.repeat(query ? width : 1)}</div>${label}</div>`;
        }).join('');
        return {
          chart:`<div class="timeline">${chart}</div>`,
          headline:`生成 ${events.length} 次 · 查询 ${lookups} 次`,
          note:done ? '第三步提交了 final_answer。' : '步数耗尽，框架额外生成了一次兜底摘要。',
          compare:`当前状态：${state}。若把步数上限改为 ${limit === 4 ? 3 : limit+1}，将生成 ${other.events.length} 次、查询 ${other.lookups} 次，状态为 ${other.state}。`,
          wins:[done && lookups === 6, !done && events.length === 5 && lookups === 12]
        };
      }
    },
    systems: {
      fields: [['业务尝试',4,1,5,' 轮'],['SDK 重试',2,0,3,' 次'],['服务状态',0,['持续 429','第 5 次恢复']]],
      play(attempts,retries,recover) {
        const groups = bench.systems(attempts,retries,recover);
        const cap = attempts * (1+retries);
        const ok = groups.flat().includes(200);
        const other = bench.systems(attempts,retries ? 0 : 2,recover).flat();
        const chart = groups.map((row,i) => `<div class="batch"><small>0${i+1}</small>${row.map(
          status => `<i class="${status === 200 ? 'ok' : ''}">${status}</i>`).join('')}</div>`).join('');
        return {
          chart:`<div class="packets">${chart}</div>`,
          headline:`发出 ${groups.flat().length} 次 · 上限 ${cap} 次`,
          note:ok ? '第 5 次成功，后续调用停止。' : `最后一次收到 429。每轮最多发送 ${1+retries} 次。`,
          compare:`本次实际调用 ${groups.length} 轮，上限为 ${attempts} × (1 + ${retries})。保持服务状态和应用配置不变，把 SDK 重试改为 ${retries ? 0 : 2}，会发出 ${other.length} 次，最终返回 ${other.at(-1)}。`,
          wins:[ok && cap === 5, ok && cap === 6 && groups.length === 2]
        };
      }
    },
    retrieval: {
      fields: [['检索词',0,bench.queries.map(q=>q.terms)],['Top K',2,1,3],['候选策略',0,['原始排序','按来源去重']]],
      play(query,k,grouped) {
        const {rows,missing,hit,coverage} = bench.retrieval(query,k,grouped);
        const other = bench.retrieval(query,k,!grouped);
        const chart = rows.map(row => `<div class="hit"><b>${row.id}</b>
          <span>${row.text.split(' ').join('')}</span><small>${row.score.toFixed(2)}</small></div>`).join('');
        return {
          chart:`<div class="ranking"><span>${bench.queries[query].question}</span>${chart}</div>`,
          headline:`Hit@${k} = ${hit} · 证据覆盖 ${coverage*100}%`,
          note:missing.length ? `还缺 ${missing.join('、')} 的事实。试试改变候选策略或 K。` : '两条证据都已进入上下文。换一道题再试。',
          compare:`当前来源：${rows.map(r=>r.source).join('、')}。切换到${grouped ? '原始排序' : '按来源去重'}，结果为 ${other.rows.map(r=>r.id).join('、')}，覆盖率 ${other.coverage*100}%。同一来源也可能有互补证据。`,
          wins:[query === 0 && k === 2 && coverage === 1, k === 3 && coverage === .5]
        };
      }
    },
    inference: {
      fields: [['上下文长度',8,1,32,'K'],['并发数',10,1,16,' 路'],['KV 头数',1,['32 · MHA','8 · GQA','1 · MQA']]],
      play(length,batch,model) {
        const {bytesPerToken,gib,capacity} = bench.inference(length*1024,batch,[32,8,1][model]);
        const amount = Number(gib.toFixed(4));
        const extra = bench.inference(length*1024+1,batch,[32,8,1][model]);
        return {
          chart:`<div class="memory"><div><strong>${amount}</strong> / 8 GiB</div>
            <div class="meter"><i style="width:${Math.min(100,gib/8*100)}%"></i></div>
            <small>每 token ${bytesPerToken/1024} KiB · ${gib>8?'超过预算':'预算内'}</small></div>`,
          headline:`最多容纳 ${capacity} 路等长序列`,
          note:'仅计算 KV。1K = 1024 token，8 GiB 已扣除权重与运行时预留。',
          compare:`按每页 16 个 token 分配。若每路再增加 1 个 token，需为每路新开一页，共多占 ${(extra.gib-gib)*1024} MiB。8 GiB 最多容纳 ${extra.capacity} 路。`,
          wins:[batch === 8 && length === 8 && gib === 8, batch === 16 && length === 32 && gib <= 8]
        };
      }
    }
  };
  const panels = [...root.querySelectorAll('[data-case]')];
  const buttons = [...root.querySelectorAll('[data-switch]')];
  const query = new URLSearchParams(location.search);
  const progress = root.querySelector('.progress');
  const completed = new Set();
  const storageKey = 'chao-lab:completed:2';
  const tasks = Object.keys(scenarios).flatMap(k=>[`${k}:0`,`${k}:1`]);
  try {
    for (const k of tasks) {
      if (localStorage.getItem(`${storageKey}:${k}`)) completed.add(k);
    }
  } catch { /* Optional local progress. */ }

  function show(key) {
    panels.forEach(p => { p.hidden = p.dataset.case !== key; });
    buttons.forEach(b => b.setAttribute('aria-pressed', b.dataset.switch === key));
  }
  function updateProgress() {
    progress.textContent = `已完成 ${completed.size} / ${tasks.length}`;
    progress.hidden = false;
    buttons.forEach(b => b.classList.toggle('solved', [0,1].every(i=>completed.has(`${b.dataset.switch}:${i}`))));
  }
  function mount(panel) {
    const key = panel.dataset.case;
    const { fields,play } = scenarios[key];
    const params = query.get('lab') === key ? (query.get('v') || '').split('.') : [];
    const levels = [...panel.querySelectorAll('[data-level]')];
    let level = query.get('lab') === key && query.get('level') === '1' ? 1 : 0;
    const controls = fields.map(([label,initial,min,max],i) => {
      const list = Array.isArray(min);
      const container = document.createElement('label');
      container.textContent = label;
      const field = document.createElement(list ? 'select' : 'input');
      if (list) {
        min.forEach((text,j) => field.add(new Option(text,j)));
      } else {
        field.type='range';
        field.min=min; field.max=max;
        container.append(document.createElement('b'));
      }
      const value = Number(params[i]);
      const valid = /^\d+$/.test(params[i]) && (list ? value < min.length : value >= min && value <= max);
      field.value = valid ? value : initial;
      field.setAttribute('aria-label', label);
      container.append(field);
      panel.querySelector('.inputs').append(container);
      return field;
    });
    const values = () => controls.map(c=>Number(c.value));
    const share = panel.querySelector('.share');
    function render() {
      controls.forEach((field, i) => {
        if (field.type !== 'range') return;
        const value = field.value + (fields[i][4] || '');
        field.previousElementSibling.textContent = value;
        field.setAttribute('aria-valuetext', value);
        const ratio = (field.value-field.min)/(field.max-field.min);
        field.style.setProperty('--fill', `${ratio*100}%`);
      });
      const {chart,headline,note,compare,wins} = play(...values());
      const win = wins[level];
      const task = `${key}:${level}`;
      panel.querySelector('.goal span').textContent = levels[level].dataset.task;
      panel.querySelector('.compare div').textContent = compare;
      panel.querySelector('.viz').innerHTML = chart;
      panel.querySelector('.result-text').innerHTML = `<strong>${win ? '挑战完成 · ' : ''}${headline}</strong><span>${note}</span>`;
      panel.classList.toggle('won',win);
      share.textContent = '复制参数链接';
      if (win && !completed.has(task)) {
        completed.add(task);
        try { localStorage.setItem(`${storageKey}:${task}`,'1'); } catch { /* session only */ }
        updateProgress();
      }
      levels.forEach((button,i) => {
        button.setAttribute('aria-pressed',i===level);
        button.classList.toggle('solved', completed.has(`${key}:${i}`));
      });
    }
    levels.forEach((button,i)=>button.addEventListener('click',()=>{ level=i; render(); }));
    controls.forEach(field=>field.addEventListener('input',render));
    panel.querySelector('.reset').addEventListener('click',()=>{
      controls.forEach((c,i)=>{ c.value=fields[i][1]; });
      render();
    });
    share.addEventListener('click', async () => {
      const url = new URL(location.pathname,location.origin);
      url.searchParams.set('lab',key);
      url.searchParams.set('v',values().join('.'));
      if (level) url.searchParams.set('level','1');
      url.hash='play';
      try {
        await navigator.clipboard.writeText(url.href);
        share.textContent = '已复制';
      } catch { window.prompt('复制以下链接即可还原参数',url.href); }
    });
    render();
    panel.querySelector('.console').hidden = false;
    panel.querySelector('.goal').hidden = false;
  }
  panels.forEach(mount);
  buttons.forEach(b => b.addEventListener('click',()=>show(b.dataset.switch)));
  const selector = root.querySelector('.switches');
  if (selector) selector.hidden=false;
  show(panels.find(p=>p.dataset.case===query.get('lab'))?.dataset.case || panels[0].dataset.case);
  updateProgress();
})();
