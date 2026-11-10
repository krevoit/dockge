/*
 * Form model for the service editor.
 *
 * A compose service is turned into editable rows (parseServiceForm) and back into a
 * compose object (buildService). Keys the form does not manage are kept from the
 * original service, and rows the user did not touch are written back exactly as they
 * were read, so opening and applying the editor never reformats a service.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

export type ListFormat = "list" | "map";

export interface PortRow {
    id: number;
    hostIp: string;
    host: string;
    container: string;
    protocol: string;
    // Long syntax entries are kept as-is and shown read-only
    raw?: object;
    orig?: unknown;
    origSig?: string;
}

export interface VolumeRow {
    id: number;
    source: string;
    target: string;
    mode: string;
    raw?: object;
    orig?: unknown;
    origSig?: string;
}

export interface KeyValueRow {
    id: number;
    key: string;
    value: string;
    // `- KEY` in list form / `KEY:` (null) in map form: the value comes from the shell
    hasValue: boolean;
    orig?: unknown;
    origSig?: string;
}

export interface NetworkEntry {
    name: string;
    // Per-service network config in map form (aliases, ipv4_address, ...), null when none
    config: any;
}

export interface DependencyEntry {
    name: string;
    // "" means plain list form (service_started)
    condition: string;
    extra: Record<string, any>;
}

export interface ServiceForm {
    name: string;
    image: string;
    restart: string;
    command: string;
    commandDisplay: string;
    commandOrig: unknown;
    networkMode: string;
    ports: PortRow[];
    volumes: VolumeRow[];
    envFormat: ListFormat;
    env: KeyValueRow[];
    networksFormat: ListFormat;
    networks: NetworkEntry[];
    dependsFormat: ListFormat;
    dependsOn: DependencyEntry[];
    health: {
        test: string;
        testDisplay: string;
        testOrig: unknown;
        interval: string;
        timeout: string;
        retries: string;
        startPeriod: string;
        disabled: boolean;
    };
    resources: {
        useDeploy: boolean;
        cpus: string;
        memory: string;
    };
    labelsFormat: ListFormat;
    labels: KeyValueRow[];
    runtime: {
        containerName: string;
        hostname: string;
        user: string;
        workingDir: string;
        entrypoint: string;
        entrypointDisplay: string;
        entrypointOrig: unknown;
        privileged: boolean;
        init: boolean;
        tty: boolean;
        stdinOpen: boolean;
    };
}

export type IssueLevel = "error" | "warning" | "info";

export interface Issue {
    level: IssueLevel;
    section: string;
    message: string;
    // Row the issue belongs to, so the field can be marked
    rowId?: number;
    field?: string;
}

export const RESTART_POLICIES = [
    { value: "no",
        label: "No" },
    { value: "always",
        label: "Always" },
    { value: "unless-stopped",
        label: "Unless stopped" },
    { value: "on-failure",
        label: "On failure" },
];

export const DEPENDENCY_CONDITIONS = [
    { value: "",
        label: "Started" },
    { value: "service_healthy",
        label: "Healthy" },
    { value: "service_completed_successfully",
        label: "Completed" },
];

let nextRowId = 1;

export function newRowId() : number {
    return nextRowId++;
}

export function clone<T>(value : T) : T {
    if (value === undefined) {
        return value;
    }
    return JSON.parse(JSON.stringify(value));
}

function str(value : unknown) : string {
    if (value === undefined || value === null) {
        return "";
    }
    return String(value);
}

function isPlainObject(value : unknown) : value is Record<string, any> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Show an exec-form array as a single line, quoting items that contain spaces
function joinArgs(value : unknown) : string {
    if (Array.isArray(value)) {
        return value.map((item) => {
            const s = str(item);
            return /\s/.test(s) || s === "" ? JSON.stringify(s) : s;
        }).join(" ");
    }
    return str(value);
}

/* ---------- ports ---------- */

export function parsePort(entry : unknown) : PortRow {
    const id = newRowId();
    if (isPlainObject(entry)) {
        return { id,
            hostIp: "",
            host: str(entry.published),
            container: str(entry.target),
            protocol: str(entry.protocol) || "tcp",
            raw: entry,
            orig: entry };
    }
    const text = str(entry);
    let rest = text;
    let protocol = "tcp";
    const slash = rest.lastIndexOf("/");
    if (slash >= 0) {
        protocol = rest.slice(slash + 1) || "tcp";
        rest = rest.slice(0, slash);
    }

    let hostIp = "";
    let host = "";
    let container : string;

    if (rest.startsWith("[")) {
        // IPv6 host address: [::1]:8080:80
        const end = rest.indexOf("]");
        hostIp = rest.slice(0, end + 1);
        rest = rest.slice(end + 2);
    }

    // Variables can contain ":" (${PORT:-80}), so only split outside ${...}
    const parts = splitOutsideVariables(rest);
    if (parts.length === 1) {
        container = parts[0];
    } else if (parts.length === 2) {
        host = parts[0];
        container = parts[1];
    } else {
        hostIp = parts.slice(0, parts.length - 2).join(":");
        host = parts[parts.length - 2];
        container = parts[parts.length - 1];
    }

    const row : PortRow = { id,
        hostIp,
        host,
        container,
        protocol,
        orig: entry };
    row.origSig = portSig(row);
    return row;
}

function portSig(row : PortRow) : string {
    return [ row.hostIp, row.host, row.container, row.protocol ].join("\u0000");
}

export function serializePort(row : PortRow) : unknown {
    if (row.raw) {
        return row.raw;
    }
    if (row.origSig !== undefined && row.origSig === portSig(row)) {
        return row.orig;
    }
    let out = "";
    if (row.hostIp.trim()) {
        out += row.hostIp.trim() + ":";
    }
    if (row.host.trim()) {
        out += row.host.trim() + ":";
    } else if (row.hostIp.trim()) {
        // ip::container publishes on a random host port
        out += ":";
    }
    out += row.container.trim();
    if (row.protocol && row.protocol !== "tcp") {
        out += "/" + row.protocol;
    }
    return out;
}

function splitOutsideVariables(text : string) : string[] {
    const parts : string[] = [];
    let depth = 0;
    let current = "";
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (c === "$" && text[i + 1] === "{") {
            depth++;
        } else if (c === "}" && depth > 0) {
            depth--;
        }
        if (c === ":" && depth === 0) {
            parts.push(current);
            current = "";
        } else {
            current += c;
        }
    }
    parts.push(current);
    return parts;
}

/* ---------- volumes ---------- */

export function parseVolume(entry : unknown) : VolumeRow {
    const id = newRowId();
    if (isPlainObject(entry)) {
        return { id,
            source: str(entry.source),
            target: str(entry.target),
            mode: entry.read_only ? "ro" : "",
            raw: entry,
            orig: entry };
    }
    const parts = splitOutsideVariables(str(entry));
    // A Windows drive letter (C:\data) is part of the source, not a separator
    if (parts.length > 2 && /^[A-Za-z]$/.test(parts[0]) && /^[\\/]/.test(parts[1])) {
        parts.splice(0, 2, parts[0] + ":" + parts[1]);
    }
    let source = "";
    let target : string;
    let mode = "";
    if (parts.length === 1) {
        target = parts[0];
    } else if (parts.length === 2) {
        source = parts[0];
        target = parts[1];
    } else {
        mode = parts[parts.length - 1];
        target = parts[parts.length - 2];
        source = parts.slice(0, parts.length - 2).join(":");
    }
    const row : VolumeRow = { id,
        source,
        target,
        mode,
        orig: entry };
    row.origSig = volumeSig(row);
    return row;
}

function volumeSig(row : VolumeRow) : string {
    return [ row.source, row.target, row.mode ].join("\u0000");
}

export function serializeVolume(row : VolumeRow) : unknown {
    if (row.raw) {
        return row.raw;
    }
    if (row.origSig !== undefined && row.origSig === volumeSig(row)) {
        return row.orig;
    }
    const parts = [];
    if (row.source.trim()) {
        parts.push(row.source.trim());
    }
    parts.push(row.target.trim());
    if (row.mode.trim()) {
        parts.push(row.mode.trim());
    }
    return parts.join(":");
}

export type VolumeKind = "bind" | "named" | "anonymous" | "long";

export function volumeKind(row : VolumeRow) : VolumeKind {
    if (row.raw) {
        return "long";
    }
    const source = row.source.trim();
    if (!source) {
        return "anonymous";
    }
    if (/^([./~$]|[A-Za-z]:[\\/])/.test(source)) {
        return "bind";
    }
    return "named";
}

/* ---------- KEY=VALUE lists (environment, labels) ---------- */

function kvSig(row : KeyValueRow) : string {
    return [ row.key, row.value, row.hasValue ].join("\u0000");
}

export function parseKeyValues(value : unknown) : { format : ListFormat,
    rows : KeyValueRow[] } {
    const rows : KeyValueRow[] = [];
    if (isPlainObject(value)) {
        for (const [ key, v ] of Object.entries(value)) {
            const row : KeyValueRow = { id: newRowId(),
                key,
                value: str(v),
                hasValue: v !== null && v !== undefined,
                orig: v };
            row.origSig = kvSig(row);
            rows.push(row);
        }
        return { format: "map",
            rows };
    }
    if (Array.isArray(value)) {
        for (const item of value) {
            const text = str(item);
            const eq = text.indexOf("=");
            const row : KeyValueRow = eq >= 0 ?
                { id: newRowId(),
                    key: text.slice(0, eq),
                    value: text.slice(eq + 1),
                    hasValue: true,
                    orig: item } :
                { id: newRowId(),
                    key: text,
                    value: "",
                    hasValue: false,
                    orig: item };
            row.origSig = kvSig(row);
            rows.push(row);
        }
    }
    return { format: "list",
        rows };
}

export function serializeKeyValues(format : ListFormat, rows : KeyValueRow[]) : unknown {
    const used = rows.filter(row => row.key.trim() || row.value.trim());
    if (used.length === 0) {
        return undefined;
    }
    if (format === "map") {
        const out : Record<string, unknown> = {};
        for (const row of used) {
            if (row.origSig !== undefined && row.origSig === kvSig(row)) {
                out[row.key] = row.orig;
            } else {
                out[row.key.trim()] = row.hasValue || row.value !== "" ? row.value : null;
            }
        }
        return out;
    }
    return used.map((row) => {
        if (row.origSig !== undefined && row.origSig === kvSig(row)) {
            return row.orig;
        }
        return row.hasValue || row.value !== "" ? `${row.key.trim()}=${row.value}` : row.key.trim();
    });
}

/* ---------- whole service ---------- */

export function parseServiceForm(name : string, service : any) : ServiceForm {
    service = isPlainObject(service) ? service : {};

    const env = parseKeyValues(service.environment);
    const labels = parseKeyValues(service.labels);

    let networksFormat : ListFormat = "list";
    let networks : NetworkEntry[] = [];
    if (Array.isArray(service.networks)) {
        networks = service.networks.map((n : unknown) => ({ name: str(n),
            config: null }));
    } else if (isPlainObject(service.networks)) {
        networksFormat = "map";
        networks = Object.entries(service.networks).map(([ n, config ]) => ({ name: n,
            config: config ?? null }));
    }

    let dependsFormat : ListFormat = "list";
    let dependsOn : DependencyEntry[] = [];
    if (Array.isArray(service.depends_on)) {
        dependsOn = service.depends_on.map((n : unknown) => ({ name: str(n),
            condition: "",
            extra: {} }));
    } else if (isPlainObject(service.depends_on)) {
        dependsFormat = "map";
        dependsOn = Object.entries(service.depends_on).map(([ n, config ] : [string, any]) => {
            const { condition, ...extra } = isPlainObject(config) ? config : {} as any;
            return { name: n,
                condition: condition === "service_started" ? "" : str(condition),
                extra };
        });
    }

    const hc = isPlainObject(service.healthcheck) ? service.healthcheck : {};
    let testDisplay = "";
    if (Array.isArray(hc.test)) {
        const [ kind, ...args ] = hc.test.map(str);
        if (kind === "CMD-SHELL") {
            testDisplay = args.join(" ");
        } else if (kind === "CMD") {
            testDisplay = joinArgs(args);
        }
    } else {
        testDisplay = str(hc.test);
    }

    const limits = service.deploy?.resources?.limits;
    const useDeploy = isPlainObject(limits) && service.cpus === undefined && service.mem_limit === undefined;

    const commandDisplay = joinArgs(service.command);
    const entrypointDisplay = joinArgs(service.entrypoint);

    return {
        name,
        image: str(service.image),
        restart: str(service.restart),
        command: commandDisplay,
        commandDisplay,
        commandOrig: service.command,
        networkMode: str(service.network_mode),
        ports: Array.isArray(service.ports) ? service.ports.map(parsePort) : [],
        volumes: Array.isArray(service.volumes) ? service.volumes.map(parseVolume) : [],
        envFormat: env.format,
        env: env.rows,
        networksFormat,
        networks,
        dependsFormat,
        dependsOn,
        health: {
            test: testDisplay,
            testDisplay,
            testOrig: hc.test,
            interval: str(hc.interval),
            timeout: str(hc.timeout),
            retries: str(hc.retries),
            startPeriod: str(hc.start_period),
            disabled: hc.disable === true || (Array.isArray(hc.test) && hc.test[0] === "NONE"),
        },
        resources: {
            useDeploy,
            cpus: str(useDeploy ? limits.cpus : service.cpus),
            memory: str(useDeploy ? limits.memory : service.mem_limit),
        },
        labelsFormat: labels.format,
        labels: labels.rows,
        runtime: {
            containerName: str(service.container_name),
            hostname: str(service.hostname),
            user: str(service.user),
            workingDir: str(service.working_dir),
            entrypoint: entrypointDisplay,
            entrypointDisplay,
            entrypointOrig: service.entrypoint,
            privileged: service.privileged === true,
            init: service.init === true,
            tty: service.tty === true,
            stdinOpen: service.stdin_open === true,
        },
    };
}

function setOrDelete(target : Record<string, any>, key : string, value : unknown) {
    if (value === undefined || value === "" || value === null) {
        delete target[key];
    } else {
        target[key] = value;
    }
}

function setFlag(target : Record<string, any>, base : Record<string, any>, key : string, value : boolean) {
    if (value) {
        target[key] = true;
    } else if (base[key] === false) {
        target[key] = false;
    } else {
        delete target[key];
    }
}

// Numbers stay numbers in the YAML (retries: 3, cpus: 0.5)
// An unchanged value keeps the type it was written with ("0.5" stays a string)
function numericOrOriginal(value : string, original : unknown) : unknown {
    if (!value.trim()) {
        return undefined;
    }
    if (original !== undefined && value.trim() === str(original)) {
        return original;
    }
    return numeric(value);
}

function numeric(value : string) : unknown {
    const trimmed = value.trim();
    if (/^\d+(\.\d+)?$/.test(trimmed)) {
        return Number(trimmed);
    }
    return trimmed;
}

/**
 * Build the compose object for the service.
 * `base` is the service as it was before editing: unmanaged keys and their order are kept.
 */
export function buildService(base : any, form : ServiceForm) : Record<string, any> {
    const s : Record<string, any> = isPlainObject(base) ? clone(base) : {};
    const orig : Record<string, any> = isPlainObject(base) ? base : {};

    setOrDelete(s, "image", form.image.trim());
    setOrDelete(s, "container_name", form.runtime.containerName.trim());
    setOrDelete(s, "hostname", form.runtime.hostname.trim());
    setOrDelete(s, "restart", form.restart);

    if (form.command === form.commandDisplay) {
        setOrDelete(s, "command", form.commandOrig);
    } else {
        setOrDelete(s, "command", form.command.trim());
    }
    if (form.runtime.entrypoint === form.runtime.entrypointDisplay) {
        setOrDelete(s, "entrypoint", form.runtime.entrypointOrig);
    } else {
        setOrDelete(s, "entrypoint", form.runtime.entrypoint.trim());
    }
    setOrDelete(s, "user", form.runtime.user.trim());
    setOrDelete(s, "working_dir", form.runtime.workingDir.trim());

    const ports = form.ports.filter(p => p.raw || p.container.trim() || p.host.trim()).map(serializePort);
    setOrDelete(s, "ports", ports.length ? ports : undefined);

    const volumes = form.volumes.filter(v => v.raw || v.target.trim() || v.source.trim()).map(serializeVolume);
    setOrDelete(s, "volumes", volumes.length ? volumes : undefined);

    setOrDelete(s, "environment", serializeKeyValues(form.envFormat, form.env));

    const networkMode = form.networkMode.trim();
    setOrDelete(s, "network_mode", networkMode);
    const networks = form.networks.filter(n => n.name.trim());
    if (networkMode || networks.length === 0) {
        delete s.networks;
    } else if (form.networksFormat === "map" || networks.some(n => n.config !== null)) {
        const out : Record<string, any> = {};
        for (const n of networks) {
            out[n.name] = n.config;
        }
        s.networks = out;
    } else {
        s.networks = networks.map(n => n.name);
    }

    const deps = form.dependsOn.filter(d => d.name.trim());
    if (deps.length === 0) {
        delete s.depends_on;
    } else if (form.dependsFormat === "map" || deps.some(d => d.condition)) {
        const out : Record<string, any> = {};
        for (const d of deps) {
            out[d.name] = { condition: d.condition || "service_started",
                ...d.extra };
        }
        s.depends_on = out;
    } else {
        s.depends_on = deps.map(d => d.name);
    }

    buildHealthcheck(s, orig, form);
    buildResources(s, form);

    setOrDelete(s, "labels", serializeKeyValues(form.labelsFormat, form.labels));

    setFlag(s, orig, "privileged", form.runtime.privileged);
    setFlag(s, orig, "init", form.runtime.init);
    setFlag(s, orig, "tty", form.runtime.tty);
    setFlag(s, orig, "stdin_open", form.runtime.stdinOpen);

    return s;
}

function buildHealthcheck(s : Record<string, any>, orig : Record<string, any>, form : ServiceForm) {
    const h = form.health;
    const hc : Record<string, any> = isPlainObject(orig.healthcheck) ? clone(orig.healthcheck) : {};

    if (h.disabled) {
        s.healthcheck = { disable: true };
        return;
    }
    delete hc.disable;
    if (Array.isArray(hc.test) && hc.test[0] === "NONE") {
        delete hc.test;
    }

    if (h.test === h.testDisplay && hc.test !== undefined) {
        // unchanged: keep the exec-form array or string as written
    } else {
        setOrDelete(hc, "test", h.test.trim());
    }
    setOrDelete(hc, "interval", h.interval.trim());
    setOrDelete(hc, "timeout", h.timeout.trim());
    setOrDelete(hc, "retries", numericOrOriginal(h.retries, hc.retries));
    setOrDelete(hc, "start_period", h.startPeriod.trim());

    if (Object.keys(hc).length === 0) {
        delete s.healthcheck;
    } else {
        s.healthcheck = hc;
    }
}

function buildResources(s : Record<string, any>, form : ServiceForm) {
    const r = form.resources;
    if (r.useDeploy) {
        const deploy = isPlainObject(s.deploy) ? s.deploy : {};
        const resources = isPlainObject(deploy.resources) ? deploy.resources : {};
        const limits = isPlainObject(resources.limits) ? resources.limits : {};
        setOrDelete(limits, "cpus", numericOrOriginal(r.cpus, limits.cpus));
        setOrDelete(limits, "memory", r.memory.trim());
        if (Object.keys(limits).length) {
            resources.limits = limits;
        } else {
            delete resources.limits;
        }
        if (Object.keys(resources).length) {
            deploy.resources = resources;
        } else {
            delete deploy.resources;
        }
        setOrDelete(s, "deploy", Object.keys(deploy).length ? deploy : undefined);
    } else {
        setOrDelete(s, "cpus", numericOrOriginal(r.cpus, s.cpus));
        setOrDelete(s, "mem_limit", r.memory.trim());
    }
}

/* ---------- validation ---------- */

const SERVICE_NAME = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;
const ENV_KEY = /^[A-Za-z_][A-Za-z0-9_.-]*$/;

function hasVariable(text : string) : boolean {
    return text.includes("$");
}

function portRange(text : string) : [number, number] | null {
    const m = /^(\d+)(?:-(\d+))?$/.exec(text.trim());
    if (!m) {
        return null;
    }
    const from = Number(m[1]);
    const to = m[2] ? Number(m[2]) : from;
    return [ from, to ];
}

function validPortSpec(text : string) : boolean {
    const range = portRange(text);
    return !!range && range[0] >= 1 && range[1] <= 65535 && range[0] <= range[1];
}

export interface PublishedPort {
    service: string;
    hostIp: string;
    range: [number, number];
    protocol: string;
}

/** Host ports published by the other services of the stack */
export function publishedPorts(services : Record<string, any>, except : string) : PublishedPort[] {
    const out : PublishedPort[] = [];
    for (const [ name, service ] of Object.entries(services || {})) {
        if (name === except || !Array.isArray(service?.ports)) {
            continue;
        }
        for (const entry of service.ports) {
            const row = parsePort(entry);
            const range = portRange(row.host);
            if (range) {
                out.push({ service: name,
                    hostIp: row.hostIp,
                    range,
                    protocol: row.protocol });
            }
        }
    }
    return out;
}

export interface ValidationContext {
    isNew: boolean;
    originalName: string;
    serviceNames: string[];
    otherPorts: PublishedPort[];
}

export function validateForm(form : ServiceForm, ctx : ValidationContext) : Issue[] {
    const issues : Issue[] = [];
    const name = form.name.trim();

    if (!name) {
        issues.push({ level: "error",
            section: "general",
            field: "name",
            message: "Service name is required" });
    } else if (!SERVICE_NAME.test(name)) {
        issues.push({ level: "error",
            section: "general",
            field: "name",
            message: "Service name can only use letters, digits, '_', '.' and '-'" });
    } else if (name !== ctx.originalName && ctx.serviceNames.includes(name)) {
        issues.push({ level: "error",
            section: "general",
            field: "name",
            message: `A service named "${name}" already exists` });
    }

    if (!form.image.trim()) {
        issues.push({ level: "warning",
            section: "general",
            field: "image",
            message: "No image set — the service needs an image or a build section" });
    } else if (!hasVariable(form.image) && !/[:@]/.test(form.image.split("/").pop() || "")) {
        issues.push({ level: "info",
            section: "general",
            field: "image",
            message: "No tag — the image resolves to :latest" });
    }

    const seen = new Map<string, number>();
    for (const row of form.ports) {
        if (row.raw) {
            continue;
        }
        if (!row.container.trim() && !row.host.trim()) {
            continue;
        }
        if (!row.container.trim()) {
            issues.push({ level: "error",
                section: "ports",
                rowId: row.id,
                field: "container",
                message: "Container port is required" });
            continue;
        }
        if (!hasVariable(row.container) && !validPortSpec(row.container)) {
            issues.push({ level: "error",
                section: "ports",
                rowId: row.id,
                field: "container",
                message: `"${row.container}" is not a valid container port` });
        }
        if (!row.host.trim() || hasVariable(row.host)) {
            continue;
        }
        if (!validPortSpec(row.host)) {
            issues.push({ level: "error",
                section: "ports",
                rowId: row.id,
                field: "host",
                message: `"${row.host}" is not a valid host port` });
            continue;
        }
        const key = `${row.hostIp}|${row.host.trim()}|${row.protocol}`;
        if (seen.has(key)) {
            issues.push({ level: "error",
                section: "ports",
                rowId: row.id,
                field: "host",
                message: `Host port ${row.host} is listed twice` });
        }
        seen.set(key, row.id);

        const range = portRange(row.host) as [number, number];
        const clash = ctx.otherPorts.find(p =>
            p.protocol === row.protocol &&
            (!p.hostIp || !row.hostIp || p.hostIp === row.hostIp) &&
            p.range[0] <= range[1] && range[0] <= p.range[1]
        );
        if (clash) {
            issues.push({ level: "error",
                section: "ports",
                rowId: row.id,
                field: "host",
                message: `Host port ${row.host} is already published by ${clash.service}` });
        }
    }

    for (const row of form.volumes) {
        if (row.raw || (!row.target.trim() && !row.source.trim())) {
            continue;
        }
        const target = row.target.trim();
        if (!target) {
            issues.push({ level: "error",
                section: "storage",
                rowId: row.id,
                field: "target",
                message: "Container path is required" });
        } else if (!hasVariable(target) && !target.startsWith("/") && !/^[A-Za-z]:[\\/]/.test(target)) {
            issues.push({ level: "error",
                section: "storage",
                rowId: row.id,
                field: "target",
                message: `Container path "${target}" must be absolute` });
        }
        if (row.mode.trim() && !/^(ro|rw|z|Z|cached|delegated|consistent|nocopy|[a-z]+(,[a-z]+)*)$/.test(row.mode.trim())) {
            issues.push({ level: "warning",
                section: "storage",
                rowId: row.id,
                field: "mode",
                message: `Unknown volume option "${row.mode}"` });
        }
    }

    validateKeys(form.env, "environment", "variable", issues, true);
    validateKeys(form.labels, "labels", "label", issues, false);

    if (form.networkMode && form.networks.length > 0) {
        issues.push({ level: "info",
            section: "networks",
            message: `Network mode "${form.networkMode}" replaces the service networks` });
    }
    if (form.networkMode === "host" && form.ports.some(p => p.host.trim() || p.container.trim())) {
        issues.push({ level: "warning",
            section: "ports",
            message: "Port mappings are ignored with host networking" });
    }

    for (const dep of form.dependsOn) {
        if (dep.name === name) {
            issues.push({ level: "error",
                section: "depends",
                message: "A service cannot depend on itself" });
        } else if (!ctx.serviceNames.includes(dep.name)) {
            issues.push({ level: "warning",
                section: "depends",
                message: `Depends on "${dep.name}", which is not in this stack` });
        }
    }

    if (form.resources.cpus.trim() && !hasVariable(form.resources.cpus) && !/^\d+(\.\d+)?$/.test(form.resources.cpus.trim())) {
        issues.push({ level: "error",
            section: "resources",
            field: "cpus",
            message: "CPU limit must be a number, like 0.5 or 2" });
    }
    if (form.resources.memory.trim() && !hasVariable(form.resources.memory) && !/^\d+(\.\d+)?\s*[bkmgBKMG]?[bB]?$/.test(form.resources.memory.trim())) {
        issues.push({ level: "error",
            section: "resources",
            field: "memory",
            message: "Memory limit must be a size, like 512m or 2g" });
    }
    if (form.health.retries.trim() && !/^\d+$/.test(form.health.retries.trim())) {
        issues.push({ level: "error",
            section: "health",
            field: "retries",
            message: "Retries must be a whole number" });
    }
    for (const [ field, label ] of [[ "interval", "Interval" ], [ "timeout", "Timeout" ], [ "startPeriod", "Start period" ]] as const) {
        const v = form.health[field].trim();
        if (v && !/^(\d+(\.\d+)?(us|ms|s|m|h))+$/.test(v)) {
            issues.push({ level: "error",
                section: "health",
                field,
                message: `${label} must be a duration, like 30s or 1m30s` });
        }
    }

    return issues;
}

function validateKeys(rows : KeyValueRow[], section : string, noun : string, issues : Issue[], strict : boolean) {
    const seen = new Set<string>();
    for (const row of rows) {
        const key = row.key.trim();
        if (!key) {
            if (row.value.trim()) {
                issues.push({ level: "error",
                    section,
                    rowId: row.id,
                    field: "key",
                    message: `A ${noun} has a value but no name` });
            }
            continue;
        }
        if (seen.has(key)) {
            issues.push({ level: "error",
                section,
                rowId: row.id,
                field: "key",
                message: `${key} is set twice` });
        }
        seen.add(key);
        if (strict && !ENV_KEY.test(key)) {
            issues.push({ level: "warning",
                section,
                rowId: row.id,
                field: "key",
                message: `${key} is not a portable variable name` });
        }
    }
}

/* ---------- helpers for the editor ---------- */

/** Parse pasted short syntax, one entry per line (or comma separated) */
export function splitPasted(text : string) : string[] {
    return text
        .split(/\r?\n|,(?=\s*[^\s])/)
        .map(line => line.trim().replace(/^-\s*/, "").replace(/^["']|["']$/g, ""))
        .filter(Boolean);
}

export function isSensitiveKey(key : string) : boolean {
    return /(pass|secret|token|key|credential|auth)/i.test(key);
}

/** The .env variable a value refers to, when it is only a variable reference */
export function referencedVariable(value : string) : string | null {
    const m = /^\$\{?([A-Za-z_][A-Za-z0-9_]*)(?::?[-?+][^}]*)?\}?$/.exec(value.trim());
    return m ? m[1] : null;
}

export function deepEqual(a : unknown, b : unknown) : boolean {
    return JSON.stringify(a) === JSON.stringify(b);
}
