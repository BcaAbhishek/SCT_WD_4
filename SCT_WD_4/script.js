const LS_KEY = "sct_todo_v1";

let state = {
    tasks: [],
    filter: "all",
    sort: "created_desc",
    search: ""
};

const el = {
    list: document.getElementById("list"),
    empty: document.getElementById("empty"),
    form: document.getElementById("createForm"),
    title: document.getElementById("title"),
    due: document.getElementById("due"),
    priority: document.getElementById("priority"),
    category: document.getElementById("category"),
    tabs: document.querySelectorAll(".tab"),
    sort: document.getElementById("sort"),
    clearDone: document.getElementById("clearDone"),
    search: document.getElementById("search"),
    clearSearch: document.getElementById("clearSearch"),
    statTotal: document.getElementById("statTotal"),
    statActive: document.getElementById("statActive"),
    statDone: document.getElementById("statDone"),
    tpl: document.getElementById("itemTpl")
};

function save() { localStorage.setItem(LS_KEY, JSON.stringify(state)); }
function load() {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
        try { state = { ...state, ...JSON.parse(raw) }; }
        catch (e) { console.warn("Failed to parse saved data"); }
    }
}
load();


const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
const fmtDue = iso => {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleString();
};


el.form.addEventListener("submit", e => {
    e.preventDefault();
    const title = el.title.value.trim();
    if (!title) return;

    const task = {
        id: uid(),
        title,
        done: false,
        createdAt: Date.now(),
        due: el.due.value || "",
        priority: el.priority.value,       // low | normal | high
        category: el.category.value.trim() // optional
    };

    state.tasks.unshift(task);
    el.form.reset();
    el.title.focus();
    save(); render();
});


el.tabs.forEach(btn => {
    btn.addEventListener("click", () => {
        el.tabs.forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        state.filter = btn.dataset.filter;
        save(); render();
    });
});

el.sort.addEventListener("change", () => {
    state.sort = el.sort.value;
    save(); render();
});

el.clearDone.addEventListener("click", () => {
    state.tasks = state.tasks.filter(t => !t.done);
    save(); render();
});

el.search.addEventListener("input", () => {
    state.search = el.search.value.trim().toLowerCase();
    render();
});
el.clearSearch.addEventListener("click", () => {
    el.search.value = "";
    state.search = "";
    render();
});


window.addEventListener("keydown", (e) => {
    if (e.key === "/") { e.preventDefault(); el.search.focus(); }
    if (e.key === "Escape") { document.activeElement.blur(); }
});


function filtered() {
    let arr = [...state.tasks];

    if (state.search) {
        arr = arr.filter(t =>
            t.title.toLowerCase().includes(state.search) ||
            (t.category && t.category.toLowerCase().includes(state.search))
        );
    }
    if (state.filter === "active") arr = arr.filter(t => !t.done);
    if (state.filter === "done") arr = arr.filter(t => t.done);

    switch (state.sort) {
        case "created_asc": arr.sort((a, b) => a.createdAt - b.createdAt); break;
        case "created_desc": arr.sort((a, b) => b.createdAt - a.createdAt); break;
        case "due_asc": arr.sort((a, b) => (a.due || "").localeCompare(b.due || "")); break;
        case "due_desc": arr.sort((a, b) => (b.due || "").localeCompare(a.due || "")); break;
        case "priority_desc":
            const order = { high: 3, normal: 2, low: 1 };
            arr.sort((a, b) => order[b.priority] - order[a.priority]); break;
        case "title_asc": arr.sort((a, b) => a.title.localeCompare(b.title)); break;
    }
    return arr;
}

function render() {
    const tasks = filtered();
    el.list.innerHTML = "";

    if (tasks.length === 0) {
        el.empty.style.display = "block";
    } else {
        el.empty.style.display = "none";
    }

    for (const t of tasks) {
        const node = el.tpl.content.firstElementChild.cloneNode(true);

        // Bind
        node.dataset.id = t.id;
        if (t.done) node.classList.add("done");

        // checkbox
        const toggle = node.querySelector(".toggle");
        toggle.checked = t.done;
        toggle.addEventListener("change", () => toggleDone(t.id, toggle.checked));

        // title (inline edit)
        const titleEl = node.querySelector(".title");
        titleEl.textContent = t.title;
        titleEl.addEventListener("dblclick", () => startEdit(titleEl, t.id));

        // meta chips
        const dueChip = node.querySelector(".chip.due");
        if (t.due) {
            dueChip.textContent = "Due • " + fmtDue(t.due);
            dueChip.classList.remove("hidden");
        }

        const catChip = node.querySelector(".chip.category");
        if (t.category) {
            catChip.textContent = t.category;
            catChip.classList.remove("hidden");
        }

        const priChip = node.querySelector(".chip.priority");
        priChip.textContent = t.priority === "high" ? "High" : (t.priority === "low" ? "Low" : "Normal");
        priChip.classList.toggle("high", t.priority === "high");
        priChip.classList.toggle("low", t.priority === "low");

       
        node.querySelector(".edit").addEventListener("click", () => startEdit(titleEl, t.id));
        node.querySelector(".delete").addEventListener("click", () => remove(t.id, node));

        el.list.appendChild(node);
    }

    
    el.statTotal.textContent = state.tasks.length;
    const doneCount = state.tasks.filter(t => t.done).length;
    el.statDone.textContent = doneCount;
    el.statActive.textContent = state.tasks.length - doneCount;
}
render();


function toggleDone(id, val) {
    const t = state.tasks.find(x => x.id === id);
    if (!t) return;
    t.done = !!val;
    save(); render();
}

function startEdit(titleEl, id) {
    titleEl.contentEditable = "true";
    titleEl.focus();

    const range = document.createRange();
    range.selectNodeContents(titleEl);
    range.collapse(false);
    const sel = window.getSelection();
    sel.removeAllRanges(); sel.addRange(range);

    function finish(commit) {
        titleEl.removeEventListener("blur", onBlur);
        titleEl.removeEventListener("keydown", onKey);
        titleEl.contentEditable = "false";
        if (commit) {
            const t = state.tasks.find(x => x.id === id);
            if (t) {
                const newText = titleEl.textContent.trim();
                t.title = newText || t.title;
            }
            save(); render();
        } else {
            render(); // revert
        }
    }

    function onBlur() { finish(true); }
    function onKey(e) {
        if (e.key === "Enter") { e.preventDefault(); finish(true); }
        if (e.key === "Escape") { e.preventDefault(); finish(false); }
    }

    titleEl.addEventListener("blur", onBlur);
    titleEl.addEventListener("keydown", onKey);
}

function remove(id, node) {
    node.style.opacity = ".3";
    node.style.transform = "scale(.98)";
    setTimeout(() => {
        state.tasks = state.tasks.filter(t => t.id !== id);
        save(); render();
    }, 120);
}


if (state.tasks.length === 0) {
    state.tasks = [
        { id: uid(), title: "Submit Task 04 – To-Do App", done: false, createdAt: Date.now() - 3600e3, due: "", priority: "high", category: "Internship" },
        { id: uid(), title: "Prepare README & Deploy", done: false, createdAt: Date.now() - 1800e3, due: "", priority: "normal", category: "Docs" },
        { id: uid(), title: "Share links on LinkedIn", done: false, createdAt: Date.now() - 600e3, due: "", priority: "low", category: "Social" }
    ];
    save(); render();
}
