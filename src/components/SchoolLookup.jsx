import { useEffect, useId, useRef, useState } from "react";
import { parseSchoolQuery, searchHighSchools } from "../lib/schools";

export default function SchoolLookup({ id, school, onPick }) {
  const listId = useId();
  const rootRef = useRef(null);
  const [query, setQuery] = useState(school?.id === "manual" ? "" : school?.name || "");
  const [selected, setSelected] = useState(school?.id && school.id !== "manual" ? school : null);
  const [manual, setManual] = useState(school?.id === "manual");
  const [manualName, setManualName] = useState(school?.id === "manual" ? school.name || "" : "");
  const [manualCity, setManualCity] = useState(school?.id === "manual" ? school.city || "" : "");
  const [manualState, setManualState] = useState(school?.id === "manual" ? school.state || "" : "");
  const [results, setResults] = useState([]);
  const [status, setStatus] = useState("idle");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return undefined;
    if (selected && query.trim() === selected.name) return undefined;
    const { name } = parseSchoolQuery(query);
    if (name.length < 3) {
      setResults([]);
      setStatus("idle");
      setOpen(false);
      return undefined;
    }
    setResults([]);
    setStatus("loading");
    setOpen(true);
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setStatus("loading");
      setOpen(true);
      try {
        const rows = await searchHighSchools(query, controller.signal);
        if (controller.signal.aborted) return;
        setResults(rows);
        setActive(0);
        setStatus(rows.length ? "ready" : "empty");
      } catch (error) {
        if (error.name === "AbortError") return;
        setResults([]);
        setStatus("error");
      }
    }, 280);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [armed, query, selected]);

  useEffect(() => {
    function onPointer(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, []);

  function publishManual(next) {
    const name = next.name.trim();
    if (name.length < 2) {
      onPick(null);
      return;
    }
    onPick({
      id: "manual",
      name,
      city: next.city.trim(),
      state: next.state.trim(),
      kind: "Other",
    });
  }

  function startManual() {
    const name = query.trim() || manualName;
    setManual(true);
    setOpen(false);
    setManualName(name);
    publishManual({ name, city: manualCity, state: manualState });
  }

  function choose(next) {
    setSelected(next);
    setQuery(next.name);
    setOpen(false);
    onPick(next);
  }

  function edit(value) {
    setArmed(true);
    setQuery(value);
    if (selected) {
      setSelected(null);
      onPick(null);
    }
  }

  function onKeyDown(event) {
    if (event.key === "Escape") {
      setOpen(false);
      return;
    }
    if (!open || status === "loading") return;
    const count = results.length + 1;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((current) => (current + 1) % count);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((current) => (current - 1 + count) % count);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (active >= results.length) startManual();
      else choose(results[active]);
    }
  }

  const showList = open && status !== "idle" && !manual;

  if (manual) {
    return (
      <div className="school-manual">
        <p className="hint">Other. Type your high school the way it should appear.</p>
        <label className="hint" htmlFor={`${id}-name`}>
          School name
        </label>
        <input
          id={`${id}-name`}
          value={manualName}
          autoComplete="organization"
          onChange={(event) => {
            const name = event.target.value;
            setManualName(name);
            publishManual({ name, city: manualCity, state: manualState });
          }}
        />
        <label className="hint" htmlFor={`${id}-city`}>
          City
        </label>
        <input
          id={`${id}-city`}
          value={manualCity}
          autoComplete="address-level2"
          onChange={(event) => {
            const city = event.target.value;
            setManualCity(city);
            publishManual({ name: manualName, city, state: manualState });
          }}
        />
        <label className="hint" htmlFor={`${id}-state`}>
          State or country
        </label>
        <input
          id={`${id}-state`}
          value={manualState}
          autoComplete="address-level1"
          onChange={(event) => {
            const state = event.target.value;
            setManualState(state);
            publishManual({ name: manualName, city: manualCity, state });
          }}
        />
        <button
          type="button"
          className="btn-text"
          onClick={() => {
            setManual(false);
            setQuery("");
            setSelected(null);
            setManualName("");
            setManualCity("");
            setManualState("");
            onPick(null);
          }}
        >
          Search the list instead
        </button>
      </div>
    );
  }

  return (
    <div className="school-lookup" ref={rootRef}>
      <input
        id={id}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          !showList ? undefined : active === results.length ? `${listId}-other` : results[active] ? `${listId}-${active}` : undefined
        }
        placeholder="Search by school name"
        autoComplete="off"
        value={query}
        onChange={(event) => edit(event.target.value)}
        onFocus={() => {
          setArmed(true);
          if (results.length || status === "empty" || status === "error" || status === "loading") setOpen(true);
        }}
        onKeyDown={onKeyDown}
      />
      {selected ? (
        <p className="hint school-picked">
          {selected.kind} school · {selected.city}, {selected.state}
        </p>
      ) : (
        <p className="hint">Type at least three letters, then choose your school. Add a state, like “Lincoln, NE”, if several match.</p>
      )}
      <button type="button" className="school-other" onClick={startManual}>
        <strong>Other</strong>
        <small>My school is not listed. I’ll type the name, city, and state.</small>
      </button>
      {showList ? (
        <ul className="school-results" id={listId} role="listbox">
          {status === "loading" ? <li className="school-note">Looking up schools…</li> : null}
          {status === "error" ? <li className="school-note">The school directory didn’t answer. Try the search again.</li> : null}
          {status === "empty" ? (
            <li className="school-note">No schools match that. Choose Other and type it.</li>
          ) : null}
          {results.map((schoolRow, index) => (
            <li key={schoolRow.id}>
              <button
                type="button"
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                className={index === active ? "is-active" : ""}
                onMouseEnter={() => setActive(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(schoolRow)}
              >
                <strong>{schoolRow.name}</strong>
                <small>
                  {schoolRow.city}, {schoolRow.state} · {schoolRow.kind}
                </small>
              </button>
            </li>
          ))}
          {status !== "loading" ? (
            <li className="school-other-row">
              <button
                type="button"
                id={`${listId}-other`}
                role="option"
                aria-selected={active === results.length}
                className={active === results.length ? "is-active" : ""}
                onMouseEnter={() => setActive(results.length)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={startManual}
              >
                <strong>Other</strong>
                <small>My school is not listed. I’ll type the name, city, and state.</small>
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
