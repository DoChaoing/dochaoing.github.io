# /// script
# requires-python = ">=3.12"
# dependencies = ["smolagents==1.26.1"]
# ///
"""Run with `uv run steps.py`. Real agent, scripted responses, no model API."""
import json
from queue import SimpleQueue

from smolagents import Model, ToolCallingAgent, tool
from smolagents.models import ChatMessage, ChatMessageToolCall, ChatMessageToolCallFunction, MessageRole


class Script(Model):
    def __init__(self, width, finish):
        super().__init__(model_id="offline")
        self.width, self.finish = width, finish
        self.events = []

    def generate(self, messages, **options):
        if not options.get("tools_to_call_from"):
            self.events.append("fallback")
            return ChatMessage(role=MessageRole.ASSISTANT, content="fallback summary")
        step = len(self.events) + 1
        final = self.finish and step == 3
        self.events.append("final_answer" if final else "lookup")
        calls = []
        for i in range(1 if final else self.width):
            fn = (ChatMessageToolCallFunction(name="final_answer", arguments={"answer": "complete"})
                  if final else ChatMessageToolCallFunction(name="lookup", arguments={"key": f"{step}-{i}"}))
            calls.append(ChatMessageToolCall(id=f"call-{step}-{i}", type="function", function=fn))
        return ChatMessage(role=MessageRole.ASSISTANT, tool_calls=calls)


def observe(limit, width, finish):
    seen = SimpleQueue()

    @tool
    def lookup(key: str) -> str:
        """Read a single fixture.

        Args:
            key: Unique row identifier.
        """
        seen.put(key)
        return "row:" + key

    model = Script(width, finish)
    agent = ToolCallingAgent(tools=[lookup], model=model, max_steps=limit, verbosity_level=-1)
    result = agent.run("Read the requested rows and summarize.", return_full_result=True)
    keys = sorted(seen.get() for _ in range(seen.qsize()))
    success = finish and limit >= 3
    rounds = 2 if success else limit
    assert keys == [f"{s}-{i}" for s in range(1, rounds+1) for i in range(width)]
    assert model.events == ["lookup"]*rounds + ["final_answer" if success else "fallback"]
    assert result.state == ("success" if success else "max_steps_error")
    return dict(limit=limit, width=width, finish=finish, events=model.events,
                lookups=keys, state=result.state, output=str(result.output))


if __name__ == "__main__":
    print(json.dumps([observe(n, w, f) for n in range(1, 5) for w in range(1, 5)
                      for f in (True, False)], indent=2))
