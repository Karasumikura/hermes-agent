"""Slot assignment of streamed tool-call deltas whose id changes at a reused index."""

from types import SimpleNamespace

from agent.chat_completion_helpers_tool_calls import _ToolCallAccumulator


def _calls(*deltas):
    acc = _ToolCallAccumulator()
    for tc_id, name, args in deltas:
        acc.feed(SimpleNamespace(index=0, id=tc_id, function=SimpleNamespace(name=name, arguments=args)))
    return [(e["function"]["name"], e["function"]["arguments"]) for _, e in sorted(acc.materialize().items())]


def test_nameless_fragments_with_fresh_ids_stay_one_call():
    # LM Studio / Kimi: fresh id on every argument fragment, name only on the first (#5254).
    assert _calls(
        ("701601222", "terminal", ""),
        ("tool-call-1", None, '{"com'),
        ("tool-call-2", None, 'mand": '),
        ("tool-call-3", None, '"ls"}'),
    ) == [("terminal", '{"command": "ls"}')]


def test_name_fragments_split_across_chunks_concatenate():
    # Mistral-style gateways split function.name across deltas (#170599): the second
    # fragment must extend the first instead of replacing it.
    assert _calls(
        ("c1", "todo_", ""),
        ("c1", "list", '{"todos": []}'),
    ) == [("todo_list", '{"todos": []}')]


def test_repeated_complete_name_is_not_doubled():
    # MiniMax via NVIDIA NIM resends the full name on every chunk (#5384): assignment
    # (not concatenation) must still win for a repeated complete name.
    assert _calls(
        ("c1", "read_file", '{"path": '),
        ("c1", "read_file", '"a.txt"}'),
    ) == [("read_file", '{"path": "a.txt"}')]


def test_cumulative_name_prefix_is_not_doubled():
    # A provider that re-sends the growing prefix each chunk must not end up with
    # "todo_todo_list".
    assert _calls(
        ("c1", "todo_", ""),
        ("c1", "todo_list", '{"todos": []}'),
    ) == [("todo_list", '{"todos": []}')]


def test_same_name_fresh_id_splits_only_after_complete_arguments():
    # A name resent on each fragment continues the call (MiniMax); a same-name delta after
    # closed arguments is a second parallel call (Ollama), even when the first is only repairable
    # JSON (trailing comma) or has brackets inside a string; a different name always splits.
    assert _calls(
        ("mm-1", "terminal", '{"command": '),
        ("mm-2", "terminal", '"echo \\"}{\\""}'),
        ("mm-3", "terminal", '{"command": "pwd",}'),
        ("mm-4", "terminal", '{"command": "ls"}'),
        ("mm-5", "read_file", "{}"),
    ) == [
        ("terminal", '{"command": "echo \\"}{\\""}'),
        ("terminal", '{"command": "pwd",}'),
        ("terminal", '{"command": "ls"}'),
        ("read_file", "{}"),
    ]
