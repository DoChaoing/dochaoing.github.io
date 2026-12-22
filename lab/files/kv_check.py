# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.2.6"]
# ///
"""Verify cached GQA against full causal attention. CPU only, no weights."""
import numpy as np

N, Q_HEADS, KV_HEADS, DIM = 9, 8, 2, 16
GROUP = Q_HEADS // KV_HEADS


def attend(q, k, v, offset):
    # q, k and v are post-projection tensors: [tokens, heads, head_dim].
    # Materialize shared heads here for clarity; these copies are NOT cached.
    scores = np.einsum("thd,shd->hts", q, k.repeat(GROUP, axis=1)) / np.sqrt(DIM)
    allowed = np.arange(len(k))[None, :] <= offset + np.arange(len(q))[:, None]
    scores = np.where(allowed, scores, -np.inf)
    weights = np.exp(scores - scores.max(axis=-1, keepdims=True))
    weights /= weights.sum(axis=-1, keepdims=True)
    return np.einsum("hts,shd->thd", weights, v.repeat(GROUP, axis=1))


def check():
    rng = np.random.default_rng(42)
    q, k, v = [rng.standard_normal((N, h, DIM)) for h in (Q_HEADS, KV_HEADS, KV_HEADS)]
    reference = attend(q, k, v, 0)
    for prefix in range(1, N):
        # Simulate a cached prefix and a new chunk of 1..8 tokens.
        cache_k = np.concatenate([k[:prefix], k[prefix:]])
        cache_v = np.concatenate([v[:prefix], v[prefix:]])
        suffix = attend(q[prefix:], cache_k, cache_v, prefix)
        np.testing.assert_allclose(suffix, reference[prefix:], atol=1e-12, rtol=0)
        wrong = attend(q[prefix:], cache_k, cache_v, 0)
        delta = np.abs(wrong - reference[prefix:]).max()
        assert delta > 1e-3
        print(f"prefix={prefix} suffix={N-prefix} ok  wrong_mask_max_error={delta:.6f}")
    print(f"one layer: {k.nbytes + v.nbytes} bytes (float64)")


if __name__ == "__main__":
    check()
