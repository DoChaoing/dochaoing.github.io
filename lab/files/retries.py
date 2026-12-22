# /// script
# requires-python = ">=3.12"
# dependencies = ["anthropic==2.24.0", "httpx2==2.18.1"]
# ///
"""Run with `uv run retries.py`. Count SDK transport requests, never send traffic."""
import json
from unittest.mock import patch

import anthropic
import httpx2


def observe(attempts, retries, recover):
    groups = []

    def respond(request):
        ok = recover and sum(map(len, groups)) == 4
        groups[-1].append(200 if ok else 429)
        if ok:
            data = dict(id="msg_offline", type="message", role="assistant", content=[],
                        model="mock", stop_reason="end_turn", stop_sequence=None,
                        usage=dict(input_tokens=0, output_tokens=0))
            return httpx2.Response(200, json=data)
        return httpx2.Response(429, headers={"retry-after-ms": "1"},
                               json={"type": "error", "error": {"type": "rate_limit_error", "message": "mock"}})

    with httpx2.Client(transport=httpx2.MockTransport(respond)) as http, patch("time.sleep"):
        # Leave the default untouched when testing two SDK retries.
        options = {} if retries == 2 else {"max_retries": retries}
        client = anthropic.Anthropic(api_key="offline", http_client=http,
                                     base_url="https://mock.invalid", **options)
        for _ in range(attempts):
            groups.append([])
            try:
                client.messages.create(model="mock", max_tokens=8,
                                       messages=[{"role": "user", "content": "test"}])
                break
            except anthropic.RateLimitError:
                continue
    cap = attempts * (retries+1)
    assert sum(map(len, groups)) == (min(5, cap) if recover else cap)
    assert (groups[-1][-1] == 200) == (recover and cap >= 5)
    return dict(attempts=attempts, retries=retries, recover=recover, groups=groups)


if __name__ == "__main__":
    print(json.dumps([observe(a, r, f) for a in range(1, 6) for r in range(4)
                      for f in (False, True)], indent=2))
