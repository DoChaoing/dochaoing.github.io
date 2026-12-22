// Chao Lab: the same functions run in the browser and in the offline tests.
const ChaoBench = (() => {
  function agent(limit, width, finish) {
    const success = finish && limit >= 3;
    const rounds = success ? 2 : limit;
    const events = Array(rounds).fill('lookup');
    events.push(success ? 'final_answer' : 'fallback');
    return { events, lookups: width * rounds, state: success ? 'success' : 'max_steps_error' };
  }

  function systems(attempts, retries, recover) {
    const groups = [];
    let total = 0;
    for (let i = 0; i < attempts; i++) {
      const group = [];
      groups.push(group);
      for (let j = 0; j <= retries; j++) {
        total++;
        const ok = recover && total === 5;
        group.push(ok ? 200 : 429);
        if (ok) return groups;
      }
    }
    return groups;
  }

  // [chunk id, source id, manually tokenized passage]. Query terms are fixed.
  const docs = [
    ['A1','api','超时 重试 超时 重试 沿用 原 操作号'],
    ['A2','api','超时 重试 超时 沿用 原 操作号'],
    ['B1','store','超时 重试 工单 与 操作号 同事务 提交'],
    ['C1','queue','提交 工单 成功 后 再 ACK'],
    ['C2','queue','提交 前 ACK 可能 丢失 工单'],
    ['D1','outbox','租约 过期 允许 重新 领取'],
    ['E1','publisher','租约 令牌 防止 旧 发布者 覆盖 状态'],
    ['F1','cache','缓存 显存 随 序列 长度 增长'],
    ['G1','model','缓存 显存 取决于 KV 头 数量'],
    ['H1','model','量化 权重 减少 权重 显存'],
  ];
  const queries = [
    {terms:'超时 重试', question:'如何避免重复建单？', gold:['A1','B1']},
    {terms:'提交 ACK', question:'何时确认消息？提前确认有什么风险？', gold:['C1','C2']},
    {terms:'租约', question:'谁能重领，谁能确认？', gold:['D1','E1']},
    {terms:'缓存 显存', question:'长度和模型结构怎样影响缓存？', gold:['F1','G1']},
  ];
  // A1 and A2 support the same fact. Count that fact only once.
  const evidence = id => id === 'A2' ? 'A1' : id;
  function rank(terms, grouped) {
    const words = docs.map(d => d[2].split(' '));
    const n = words.length;
    const avg = words.reduce((sum, row) => sum + row.length, 0) / n;
    const k1 = 1.2, b = 0.75;
    const scores = docs.map(([id, source, text], i) => {
      let score = 0;
      for (const term of terms.split(' ')) {
        const df = words.filter(row => row.includes(term)).length;
        const tf = words[i].filter(t => t === term).length;
        const idf = Math.log(1 + (n - df + .5) / (df + .5));
        score += idf * tf * (k1+1) / (tf + k1*(1-b + b*words[i].length/avg));
      }
      return { id, source, text, score };
    }).filter(row => row.score > 0).sort((a,b) => b.score-a.score || a.id.localeCompare(b.id));
    return grouped ? scores.filter((r,i) => scores.findIndex(x => x.source === r.source) === i) : scores;
  }
  function retrieval(query, k, grouped) {
    const {terms, gold} = queries[query];
    const rows = rank(terms, grouped).slice(0,k);
    const missing = gold.filter(id => !rows.some(row => evidence(row.id) === id));
    return { rows, missing, hit: Number(missing.length < gold.length), coverage: 1-missing.length/gold.length };
  }

  // All layers use the same number of KV heads. BF16, 16-token pages.
  function inference(tokens, batch, heads) {
    const bytesPerToken = 2 * 32 * heads * 128 * 2;
    const allocated = Math.ceil(tokens/16)*16;
    const gib = allocated * batch * bytesPerToken / (2**30);
    const capacity = Math.floor(8 * (2**30) / (bytesPerToken*allocated));
    return { bytesPerToken, allocated, gib, capacity };
  }
  return { agent, systems, docs, queries, rank, retrieval, inference };
})();
if (typeof module !== 'undefined') module.exports = ChaoBench;
