<template>
    <BModal
        :model-value="open"
        size="xl"
        fullscreen="lg"
        centered
        hide-header
        hide-footer
        no-close-on-backdrop
        no-close-on-esc
        :auto-focus="false"
        modal-class="service-editor-modal"
        body-class="p-0"
        @update:model-value="$emit('update:open', $event)"
    >
        <div v-if="form" class="se">
            <!-- Header -->
            <header class="se-header">
                <div class="se-avatar" aria-hidden="true">{{ avatarLetter }}</div>
                <div class="se-title">
                    <div class="se-crumb">
                        <span>{{ stackName || "new stack" }}</span>
                        <span class="sep">›</span>
                        <span>services</span>
                    </div>
                    <h2>
                        <template v-if="isNew">New service</template>
                        <template v-else>Edit service</template>
                        <code v-if="form.name.trim()">{{ form.name.trim() }}</code>
                    </h2>
                </div>
                <span v-if="status" class="se-pill" :class="statusClass">
                    <span class="dot"></span>{{ status }}
                </span>
                <span v-if="changeCount > 0" class="se-pill warn">
                    {{ changeCount }} unsaved {{ changeCount === 1 ? "change" : "changes" }}
                </span>
                <div class="se-spacer"></div>
                <div class="se-seg" role="tablist" aria-label="Editor view">
                    <button
                        v-for="m in modes"
                        :key="m.value"
                        type="button"
                        role="tab"
                        :aria-selected="mode === m.value"
                        :class="{ on: mode === m.value, 'hide-narrow': m.value === 'split' }"
                        @click="setMode(m.value)"
                    >
                        {{ m.label }}
                    </button>
                </div>
                <button type="button" class="se-icon-btn" aria-label="Close" @click="requestClose">
                    <font-awesome-icon icon="times" />
                </button>
            </header>

            <div class="se-body" :class="'mode-' + mode">
                <!-- Section nav -->
                <nav v-if="mode !== 'yaml'" class="se-nav" aria-label="Sections">
                    <template v-for="section in sections" :key="section.id">
                        <div v-if="section.group" class="se-nav-group">{{ section.group }}</div>
                        <button
                            type="button"
                            class="se-nav-item"
                            :data-nav="section.id"
                            :class="{ on: activeSection === section.id }"
                            @click="scrollToSection(section.id)"
                        >
                            <font-awesome-icon :icon="section.icon" class="ic" fixed-width />
                            <span class="label">{{ section.label }}</span>
                            <span v-if="sectionLevel(section.id)" class="flag" :class="sectionLevel(section.id)" :title="sectionIssueTitle(section.id)"></span>
                            <span v-else-if="section.count()" class="count">{{ section.count() }}</span>
                        </button>
                    </template>
                </nav>

                <!-- YAML mode -->
                <div v-if="mode === 'yaml'" class="se-yaml-mode">
                    <div class="se-yaml-head">
                        <span>Editing <code>services.{{ form.name.trim() || "…" }}</code> as YAML</span>
                        <span v-if="yamlError" class="err"><font-awesome-icon icon="triangle-exclamation" /> {{ yamlError }}</span>
                        <span v-else class="ok"><font-awesome-icon icon="check" /> Valid</span>
                    </div>
                    <code-mirror
                        v-model="yamlText"
                        class="se-codemirror"
                        :extensions="yamlExtensions"
                        :dark="$root.isDark"
                        wrap
                        tab
                        basic
                        @update:model-value="onYamlInput"
                    />
                </div>

                <!-- Form -->
                <div v-else ref="main" class="se-main" @scroll.passive="onMainScroll">
                    <!-- General -->
                    <section id="se-general" class="se-sec" data-section="general">
                        <div class="se-sec-head">
                            <h3>General</h3>
                            <small>What to run and when to restart it</small>
                        </div>
                        <div class="se-grid se-grid-general">
                            <div>
                                <label class="se-label" for="se-name">Service name</label>
                                <input
                                    id="se-name"
                                    ref="nameInput"
                                    v-model="form.name"
                                    class="se-input mono"
                                    :class="fieldClass('general', 'name')"
                                    placeholder="web"
                                    autocomplete="off"
                                    spellcheck="false"
                                    @blur="nameTouched = true"
                                />
                                <div v-if="fieldMessage('general', 'name')" class="se-field-msg" :class="fieldClass('general', 'name')">{{ fieldMessage('general', 'name') }}</div>
                            </div>
                            <div>
                                <label class="se-label" for="se-image">Image</label>
                                <div class="se-input-wrap">
                                    <input
                                        id="se-image"
                                        v-model="form.image"
                                        class="se-input mono"
                                        :class="fieldClass('general', 'image')"
                                        placeholder="nginx:1.27-alpine"
                                        list="se-image-list"
                                        autocomplete="off"
                                        spellcheck="false"
                                    />
                                    <span v-if="imageTag" class="se-input-badge">{{ imageTag }}</span>
                                </div>
                                <datalist id="se-image-list">
                                    <option v-for="img in imageSuggestions" :key="img" :value="img" />
                                </datalist>
                                <div v-if="hasUpdate && !isNew" class="se-hint">
                                    <font-awesome-icon icon="cloud-arrow-down" /> A newer image is available — Update the stack to pull it.
                                </div>
                                <div v-else-if="fieldMessage('general', 'image')" class="se-field-msg" :class="fieldClass('general', 'image')">{{ fieldMessage('general', 'image') }}</div>
                            </div>
                        </div>
                        <div class="se-field">
                            <span class="se-label">Restart policy</span>
                            <div class="se-chips" role="radiogroup" aria-label="Restart policy">
                                <button
                                    v-for="policy in restartPolicies"
                                    :key="policy.value"
                                    type="button"
                                    role="radio"
                                    class="se-chip"
                                    :class="{ on: form.restart === policy.value }"
                                    :aria-checked="form.restart === policy.value"
                                    @click="form.restart = form.restart === policy.value ? '' : policy.value"
                                >
                                    {{ policy.label }}
                                </button>
                                <span v-if="!form.restart" class="se-chip-note">Not set — Docker's default is “no”</span>
                                <span v-else-if="!knownRestart" class="se-chip on">{{ form.restart }}</span>
                            </div>
                        </div>
                        <div class="se-field">
                            <label class="se-label" for="se-command">Command <i>optional</i></label>
                            <input
                                id="se-command"
                                v-model="form.command"
                                class="se-input mono"
                                placeholder="Leave blank to use the image's default command"
                                autocomplete="off"
                                spellcheck="false"
                            />
                        </div>
                    </section>

                    <!-- Ports -->
                    <section id="se-ports" class="se-sec" data-section="ports">
                        <div class="se-sec-head">
                            <h3>Ports</h3>
                            <small>Publish container ports on the host</small>
                            <div class="se-spacer"></div>
                            <button type="button" class="se-link" @click="togglePaste('ports')">{{ paste.section === 'ports' ? "Close" : "Paste short syntax" }}</button>
                        </div>
                        <div v-if="paste.section === 'ports'" class="se-paste">
                            <textarea v-model="paste.text" class="se-input mono" rows="3" placeholder="8080:80&#10;127.0.0.1:5432:5432&#10;53:53/udp" spellcheck="false"></textarea>
                            <button type="button" class="btn btn-primary btn-sm" @click="applyPaste">Add {{ pasteCount }} {{ pasteCount === 1 ? "entry" : "entries" }}</button>
                        </div>
                        <div class="se-table ports">
                            <div v-if="form.ports.length" class="se-tr se-th">
                                <span>Host port</span><span></span><span>Container port</span><span>Protocol</span><span>Opens at</span><span></span>
                            </div>
                            <template v-for="row in form.ports" :key="row.id">
                                <div v-if="row.raw" class="se-tr se-tr-raw">
                                    <span class="se-raw"><font-awesome-icon icon="info-circle" /> Long syntax: <code>{{ rawSummary(row.raw) }}</code> — edit in YAML</span>
                                    <button type="button" class="se-rm" aria-label="Remove port" @click="removeRow(form.ports, row)"><font-awesome-icon icon="times" /></button>
                                </div>
                                <div v-else class="se-tr" :data-row="row.id">
                                    <div class="se-cell-wrap">
                                        <input v-if="row.hostIp" v-model="row.hostIp" class="se-cell mono ip" aria-label="Host IP" spellcheck="false" />
                                        <input v-model="row.host" class="se-cell mono" :class="fieldClass('ports', 'host', row.id)" placeholder="random" aria-label="Host port" spellcheck="false" />
                                    </div>
                                    <span class="se-arrow"><font-awesome-icon icon="arrow-right" /></span>
                                    <input v-model="row.container" class="se-cell mono" :class="fieldClass('ports', 'container', row.id)" placeholder="80" aria-label="Container port" spellcheck="false" />
                                    <select v-model="row.protocol" class="se-cell" aria-label="Protocol">
                                        <option value="tcp">TCP</option>
                                        <option value="udp">UDP</option>
                                        <option value="sctp">SCTP</option>
                                    </select>
                                    <a v-if="portLink(row)" :href="portLink(row).url" target="_blank" rel="noopener" class="se-port-link mono">
                                        <font-awesome-icon icon="external-link-square-alt" /> {{ portLink(row).display }}
                                    </a>
                                    <span v-else class="se-muted">—</span>
                                    <button type="button" class="se-rm" aria-label="Remove port" @click="removeRow(form.ports, row)"><font-awesome-icon icon="times" /></button>
                                </div>
                                <div v-for="msg in rowMessages('ports', row.id)" :key="msg.message" class="se-row-msg" :class="msg.level">
                                    <font-awesome-icon icon="triangle-exclamation" /> {{ msg.message }}
                                </div>
                            </template>
                            <div v-for="msg in sectionMessages('ports')" :key="msg.message" class="se-row-msg" :class="msg.level">
                                <font-awesome-icon icon="triangle-exclamation" /> {{ msg.message }}
                            </div>
                            <button type="button" class="se-add" @click="addPort"><font-awesome-icon icon="plus" /> Add port mapping</button>
                        </div>
                    </section>

                    <!-- Storage -->
                    <section id="se-storage" class="se-sec" data-section="storage">
                        <div class="se-sec-head">
                            <h3>Storage</h3>
                            <small>Bind mounts and named volumes</small>
                            <div class="se-spacer"></div>
                            <button type="button" class="se-link" @click="togglePaste('storage')">{{ paste.section === 'storage' ? "Close" : "Paste short syntax" }}</button>
                        </div>
                        <div v-if="paste.section === 'storage'" class="se-paste">
                            <textarea v-model="paste.text" class="se-input mono" rows="3" placeholder="./data:/var/lib/app&#10;app_cache:/cache:ro" spellcheck="false"></textarea>
                            <button type="button" class="btn btn-primary btn-sm" @click="applyPaste">Add {{ pasteCount }} {{ pasteCount === 1 ? "entry" : "entries" }}</button>
                        </div>
                        <div class="se-table volumes">
                            <div v-if="form.volumes.length" class="se-tr se-th">
                                <span>Type</span><span>Source on host / volume</span><span></span><span>Path in container</span><span>Read-only</span><span></span>
                            </div>
                            <template v-for="row in form.volumes" :key="row.id">
                                <div v-if="row.raw" class="se-tr se-tr-raw">
                                    <span class="se-raw"><font-awesome-icon icon="info-circle" /> Long syntax: <code>{{ rawSummary(row.raw) }}</code> — edit in YAML</span>
                                    <button type="button" class="se-rm" aria-label="Remove volume" @click="removeRow(form.volumes, row)"><font-awesome-icon icon="times" /></button>
                                </div>
                                <div v-else class="se-tr" :data-row="row.id">
                                    <span class="se-kind" :class="volumeKind(row)">{{ volumeKindLabel(row) }}</span>
                                    <input v-model="row.source" class="se-cell mono" :placeholder="'./data or volume name'" aria-label="Source" spellcheck="false" />
                                    <span class="se-arrow"><font-awesome-icon icon="arrow-right" /></span>
                                    <input v-model="row.target" class="se-cell mono" :class="fieldClass('storage', 'target', row.id)" placeholder="/data" aria-label="Container path" spellcheck="false" />
                                    <label class="se-switch" :title="row.mode && row.mode !== 'ro' && row.mode !== 'rw' ? 'Options: ' + row.mode : 'Mount read-only'">
                                        <input type="checkbox" :checked="isReadOnly(row)" @change="setReadOnly(row, $event.target.checked)" />
                                        <span class="track"></span>
                                    </label>
                                    <button type="button" class="se-rm" aria-label="Remove volume" @click="removeRow(form.volumes, row)"><font-awesome-icon icon="times" /></button>
                                </div>
                                <div v-for="msg in rowMessages('storage', row.id)" :key="msg.message" class="se-row-msg" :class="msg.level">
                                    <font-awesome-icon icon="triangle-exclamation" /> {{ msg.message }}
                                </div>
                            </template>
                            <button type="button" class="se-add" @click="addVolume"><font-awesome-icon icon="plus" /> Add mount</button>
                        </div>
                        <div v-if="newNamedVolumes.length" class="se-hint">
                            <font-awesome-icon icon="info-circle" /> {{ newNamedVolumes.join(", ") }} will be declared as {{ newNamedVolumes.length === 1 ? "a named volume" : "named volumes" }} in the stack.
                        </div>
                    </section>

                    <!-- Environment -->
                    <section id="se-environment" class="se-sec" data-section="environment">
                        <div class="se-sec-head">
                            <h3>Environment</h3>
                            <small>{{ envSummary }}</small>
                            <div class="se-spacer"></div>
                            <button type="button" class="se-link" @click="togglePaste('environment')">{{ paste.section === 'environment' ? "Close" : "Paste KEY=VALUE" }}</button>
                        </div>
                        <div v-if="paste.section === 'environment'" class="se-paste">
                            <textarea v-model="paste.text" class="se-input mono" rows="4" placeholder="TZ=Europe/Berlin&#10;PUID=1000" spellcheck="false"></textarea>
                            <button type="button" class="btn btn-primary btn-sm" @click="applyPaste">Add {{ pasteCount }} {{ pasteCount === 1 ? "variable" : "variables" }}</button>
                        </div>
                        <KeyValueTable
                            :rows="form.env"
                            section="environment"
                            noun="variable"
                            :issues="issues"
                            :env-vars="envVars"
                            allow-env-move
                            @add="addKeyValue(form.env)"
                            @remove="removeRow(form.env, $event)"
                            @move-to-env="moveToEnv"
                        />
                    </section>

                    <!-- Networks -->
                    <section id="se-networks" class="se-sec" data-section="networks">
                        <div class="se-sec-head">
                            <h3>Networks</h3>
                            <small>Which networks the service joins</small>
                        </div>
                        <div class="se-field">
                            <span class="se-label">Network mode</span>
                            <div class="se-chips" role="radiogroup" aria-label="Network mode">
                                <button
                                    v-for="m in networkModes"
                                    :key="m.value"
                                    type="button"
                                    role="radio"
                                    class="se-chip"
                                    :class="{ on: networkModeChoice === m.value }"
                                    :aria-checked="networkModeChoice === m.value"
                                    @click="setNetworkMode(m.value)"
                                >
                                    {{ m.label }}
                                </button>
                                <input
                                    v-if="networkModeChoice === 'other'"
                                    v-model="form.networkMode"
                                    class="se-input mono se-inline-input"
                                    placeholder="service:vpn"
                                    aria-label="Network mode"
                                    spellcheck="false"
                                />
                            </div>
                        </div>
                        <div v-if="!form.networkMode" class="se-field">
                            <span class="se-label">Networks</span>
                            <div class="se-chips">
                                <button
                                    v-for="net in networkOptions"
                                    :key="net.name"
                                    type="button"
                                    class="se-chip net"
                                    :class="{ on: hasNetwork(net.name) }"
                                    :aria-pressed="hasNetwork(net.name)"
                                    @click="toggleNetwork(net)"
                                >
                                    <font-awesome-icon :icon="hasNetwork(net.name) ? 'check' : 'plus'" class="me-1" />
                                    {{ net.name }}
                                    <span v-if="net.external" class="se-tag">host</span>
                                    <span v-else-if="net.isNew" class="se-tag">new</span>
                                </button>
                                <form class="se-new-net" @submit.prevent="addNewNetwork">
                                    <input v-model="newNetworkName" class="se-input mono se-inline-input" placeholder="new network" aria-label="New network name" spellcheck="false" />
                                </form>
                            </div>
                            <div class="se-hint">
                                With no networks selected the service joins the stack's default network.
                                <template v-if="hostNetworks.length">“host” networks already exist on the Docker host and are added as external.</template>
                            </div>
                        </div>
                        <div v-for="msg in sectionMessages('networks')" :key="msg.message" class="se-row-msg" :class="msg.level">
                            <font-awesome-icon icon="info-circle" /> {{ msg.message }}
                        </div>
                    </section>

                    <!-- Depends on -->
                    <section id="se-depends" class="se-sec" data-section="depends">
                        <div class="se-sec-head">
                            <h3>Depends on</h3>
                            <small>Start these services first</small>
                        </div>
                        <div v-if="dependencyOptions.length === 0" class="se-empty">This is the only service in the stack.</div>
                        <div v-else class="se-deps">
                            <div v-for="dep in dependencyOptions" :key="dep" class="se-dep" :class="{ on: dependency(dep) }">
                                <label class="se-check">
                                    <input type="checkbox" :checked="!!dependency(dep)" @change="toggleDependency(dep, $event.target.checked)" />
                                    <span class="mono">{{ dep }}</span>
                                    <span v-if="!services[dep]" class="se-tag">not in stack</span>
                                </label>
                                <div v-if="dependency(dep)" class="se-seg small" role="radiogroup" :aria-label="'Wait for ' + dep">
                                    <button
                                        v-for="c in dependencyConditions"
                                        :key="c.value"
                                        type="button"
                                        role="radio"
                                        :aria-checked="dependency(dep).condition === c.value"
                                        :class="{ on: dependency(dep).condition === c.value }"
                                        @click="dependency(dep).condition = c.value"
                                    >
                                        {{ c.label }}
                                    </button>
                                </div>
                            </div>
                        </div>
                        <div v-for="msg in sectionMessages('depends')" :key="msg.message" class="se-row-msg" :class="msg.level">
                            <font-awesome-icon icon="triangle-exclamation" /> {{ msg.message }}
                        </div>
                    </section>

                    <!-- Healthcheck -->
                    <section id="se-health" class="se-sec" data-section="health">
                        <div class="se-sec-head">
                            <h3>Healthcheck</h3>
                            <small>How Docker decides the container is healthy</small>
                            <div class="se-spacer"></div>
                            <label class="se-check small">
                                <input v-model="form.health.disabled" type="checkbox" />
                                <span>Disable the image's healthcheck</span>
                            </label>
                        </div>
                        <template v-if="!form.health.disabled">
                            <div class="se-field mt-0">
                                <label class="se-label" for="se-health-test">Test command <i>runs in a shell inside the container</i></label>
                                <input id="se-health-test" v-model="form.health.test" class="se-input mono" placeholder="curl -fsS http://localhost/ || exit 1" spellcheck="false" />
                            </div>
                            <div class="se-grid se-grid-4">
                                <div>
                                    <label class="se-label" for="se-health-interval">Interval</label>
                                    <input id="se-health-interval" v-model="form.health.interval" class="se-input mono" :class="fieldClass('health', 'interval')" placeholder="30s" />
                                </div>
                                <div>
                                    <label class="se-label" for="se-health-timeout">Timeout</label>
                                    <input id="se-health-timeout" v-model="form.health.timeout" class="se-input mono" :class="fieldClass('health', 'timeout')" placeholder="30s" />
                                </div>
                                <div>
                                    <label class="se-label" for="se-health-retries">Retries</label>
                                    <input id="se-health-retries" v-model="form.health.retries" class="se-input mono" :class="fieldClass('health', 'retries')" placeholder="3" inputmode="numeric" />
                                </div>
                                <div>
                                    <label class="se-label" for="se-health-start">Start period</label>
                                    <input id="se-health-start" v-model="form.health.startPeriod" class="se-input mono" :class="fieldClass('health', 'startPeriod')" placeholder="0s" />
                                </div>
                            </div>
                        </template>
                        <div v-for="msg in sectionMessages('health', true)" :key="msg.message" class="se-row-msg" :class="msg.level">
                            <font-awesome-icon icon="triangle-exclamation" /> {{ msg.message }}
                        </div>
                    </section>

                    <!-- Resources -->
                    <section id="se-resources" class="se-sec" data-section="resources">
                        <div class="se-sec-head">
                            <h3>Resources</h3>
                            <small>Limits; leave blank for no limit</small>
                        </div>
                        <div class="se-grid se-grid-2">
                            <div>
                                <label class="se-label" for="se-cpus">CPU limit <i>cores</i></label>
                                <input id="se-cpus" v-model="form.resources.cpus" class="se-input mono" :class="fieldClass('resources', 'cpus')" placeholder="e.g. 1.5" inputmode="decimal" />
                            </div>
                            <div>
                                <label class="se-label" for="se-memory">Memory limit</label>
                                <input id="se-memory" v-model="form.resources.memory" class="se-input mono" :class="fieldClass('resources', 'memory')" placeholder="e.g. 512m or 2g" />
                            </div>
                        </div>
                        <div class="se-hint">
                            Written as <code>{{ form.resources.useDeploy ? "deploy.resources.limits" : "cpus / mem_limit" }}</code>.
                        </div>
                        <div v-for="msg in sectionMessages('resources', true)" :key="msg.message" class="se-row-msg" :class="msg.level">
                            <font-awesome-icon icon="triangle-exclamation" /> {{ msg.message }}
                        </div>
                    </section>

                    <!-- Labels -->
                    <section id="se-labels" class="se-sec" data-section="labels">
                        <div class="se-sec-head">
                            <h3>Labels</h3>
                            <small>Metadata for tools like Traefik or Watchtower</small>
                        </div>
                        <KeyValueTable
                            :rows="form.labels"
                            section="labels"
                            noun="label"
                            :issues="issues"
                            @add="addKeyValue(form.labels)"
                            @remove="removeRow(form.labels, $event)"
                        />
                    </section>

                    <!-- Runtime -->
                    <section id="se-runtime" class="se-sec" data-section="runtime">
                        <div class="se-sec-head">
                            <h3>Runtime &amp; user</h3>
                            <small>Optional overrides</small>
                        </div>
                        <div class="se-grid se-grid-2">
                            <div>
                                <label class="se-label" for="se-container-name">Container name</label>
                                <input id="se-container-name" v-model="form.runtime.containerName" class="se-input mono" :placeholder="defaultContainerName" spellcheck="false" />
                            </div>
                            <div>
                                <label class="se-label" for="se-hostname">Hostname</label>
                                <input id="se-hostname" v-model="form.runtime.hostname" class="se-input mono" spellcheck="false" />
                            </div>
                            <div>
                                <label class="se-label" for="se-user">User</label>
                                <input id="se-user" v-model="form.runtime.user" class="se-input mono" placeholder="1000:1000" spellcheck="false" />
                            </div>
                            <div>
                                <label class="se-label" for="se-workdir">Working directory</label>
                                <input id="se-workdir" v-model="form.runtime.workingDir" class="se-input mono" placeholder="/app" spellcheck="false" />
                            </div>
                        </div>
                        <div class="se-field">
                            <label class="se-label" for="se-entrypoint">Entrypoint</label>
                            <input id="se-entrypoint" v-model="form.runtime.entrypoint" class="se-input mono" placeholder="Leave blank to use the image's entrypoint" spellcheck="false" />
                        </div>
                        <div class="se-toggles">
                            <label class="se-check"><input v-model="form.runtime.init" type="checkbox" /><span>Run an init process <i>(init)</i></span></label>
                            <label class="se-check"><input v-model="form.runtime.tty" type="checkbox" /><span>Allocate a TTY <i>(tty)</i></span></label>
                            <label class="se-check"><input v-model="form.runtime.stdinOpen" type="checkbox" /><span>Keep stdin open <i>(stdin_open)</i></span></label>
                            <label class="se-check danger"><input v-model="form.runtime.privileged" type="checkbox" /><span>Privileged <i>— full access to the host</i></span></label>
                        </div>
                    </section>
                </div>

                <!-- Live preview -->
                <aside v-if="mode === 'split'" class="se-preview">
                    <div class="se-preview-head">
                        <b>Live preview</b>
                        <span class="file">{{ composeFileName }}</span>
                        <div class="se-spacer"></div>
                        <button type="button" class="se-link" @click="copyYaml">{{ copied ? "Copied" : "Copy" }}</button>
                    </div>
                    <pre class="se-code" aria-label="Generated YAML"><span
                        v-for="(line, i) in previewLines"
                        :key="i"
                        class="line"
                        :class="{ changed: line.changed }"
                    ><span class="ln">{{ i + 1 }}</span><span>{{ line.indent }}</span><span v-if="line.dash" class="t-dash">{{ line.dash }}</span><span v-if="line.key" class="t-key">{{ line.key }}</span><span v-if="line.key" class="t-punct">:</span><span :class="line.valueClass">{{ line.value }}</span><span v-if="line.comment" class="t-comment">{{ line.comment }}</span>
</span></pre>
                    <div class="se-checks">
                        <div v-if="visibleIssues.length === 0" class="se-check-row ok">
                            <span class="mark"><font-awesome-icon icon="check" /></span>No problems found
                        </div>
                        <button
                            v-for="issue in visibleIssues"
                            :key="issue.section + issue.message"
                            type="button"
                            class="se-check-row"
                            :class="issue.level"
                            @click="scrollToSection(issue.section)"
                        >
                            <span class="mark"><font-awesome-icon :icon="issue.level === 'info' ? 'info-circle' : 'triangle-exclamation'" /></span>{{ issue.message }}
                        </button>
                    </div>
                </aside>
            </div>

            <!-- Footer -->
            <footer class="se-footer">
                <button v-if="!isNew" type="button" class="btn se-danger" aria-label="Remove service" title="Remove service" @click="removeService">
                    <font-awesome-icon icon="trash" /><span class="se-danger-label">Remove service</span>
                </button>
                <div class="se-spacer"></div>
                <span v-if="errorCount" class="se-footer-note err">
                    <font-awesome-icon icon="triangle-exclamation" /> Fix {{ errorCount }} {{ errorCount === 1 ? "problem" : "problems" }} to continue
                </span>
                <span v-else class="se-footer-note">Changes go to the stack draft — deploy to run them</span>
                <button type="button" class="btn btn-normal" @click="requestClose">Cancel <kbd>Esc</kbd></button>
                <button type="button" class="btn btn-normal" :disabled="!canApply" @click="apply(false)">
                    {{ isNew ? "Add service" : "Apply" }}
                </button>
                <button type="button" class="btn btn-primary" :disabled="!canApply || !canDeploy" :title="canDeploy ? '' : 'Name the stack first'" @click="apply(true)">
                    <font-awesome-icon icon="rocket" class="me-1" />
                    {{ isNew ? "Add & deploy" : "Apply & deploy" }}
                    <kbd>{{ modKey }}↵</kbd>
                </button>
            </footer>
        </div>
    </BModal>
</template>

<script>
import { defineComponent } from "vue";
import { BModal } from "bootstrap-vue-next";
import CodeMirror from "vue-codemirror6";
import { yaml as yamlLanguage } from "@codemirror/lang-yaml";
import { dracula, tomorrow } from "thememirror";
import { parse as parseYAML, stringify as stringifyYAML } from "yaml";
import { parseDockerPort } from "../../../common/util-common";
import KeyValueTable from "./ServiceEditorKeyValues.vue";
import {
    buildService,
    clone,
    deepEqual,
    DEPENDENCY_CONDITIONS,
    newRowId,
    parseKeyValues,
    parsePort,
    parseServiceForm,
    parseVolume,
    publishedPorts,
    RESTART_POLICIES,
    splitPasted,
    validateForm,
    volumeKind,
} from "../service-form";

const MODE_STORAGE_KEY = "dockge.serviceEditor.mode";

const NETWORK_MODES = [
    { value: "",
        label: "Stack networks" },
    { value: "host",
        label: "Host" },
    { value: "bridge",
        label: "Bridge" },
    { value: "none",
        label: "None" },
    { value: "other",
        label: "Other…" },
];

// Split one YAML line for the preview's highlighting
function tokenizeLine(text) {
    const m = /^(\s*)(- )?(?:([^\s#'"][^:#]*?|"[^"]*"|'[^']*'):(?=\s|$))?(.*?)(\s+#.*)?$/.exec(text);
    if (!m) {
        return { indent: "",
            value: text };
    }
    const [ , indent, dash, key, rest, comment ] = m;
    let valueClass = "t-str";
    const v = (rest || "").trim();
    if (/^-?\d+(\.\d+)?$/.test(v) || /^(true|false|null|~)$/.test(v)) {
        valueClass = "t-num";
    } else if (v.startsWith("|") || v.startsWith(">")) {
        valueClass = "t-punct";
    }
    return { indent,
        dash,
        key,
        value: rest,
        valueClass,
        comment };
}

export default defineComponent({
    components: {
        BModal,
        CodeMirror,
        KeyValueTable,
    },
    props: {
        open: {
            type: Boolean,
            default: false,
        },
        // null for a new service
        serviceName: {
            type: String,
            default: null,
        },
        services: {
            type: Object,
            default: () => ({}),
        },
        composeNetworks: {
            type: Array,
            default: () => [],
        },
        hostNetworks: {
            type: Array,
            default: () => [],
        },
        composeVolumes: {
            type: Array,
            default: () => [],
        },
        // Contents of the stack's .env file
        envFile: {
            type: String,
            default: "",
        },
        stackName: {
            type: String,
            default: "",
        },
        composeFileName: {
            type: String,
            default: "compose.yaml",
        },
        status: {
            type: String,
            default: "",
        },
        hasUpdate: {
            type: Boolean,
            default: false,
        },
        hostname: {
            type: String,
            default: "",
        },
        canDeploy: {
            type: Boolean,
            default: true,
        },
    },
    emits: [ "update:open", "apply", "remove" ],
    data() {
        return {
            form: null,
            base: {},
            original: {},
            originalYaml: "",
            mode: "split",
            yamlText: "",
            yamlError: "",
            activeSection: "general",
            paste: { section: "",
                text: "" },
            newNetworkName: "",
            // Networks created in this editor, and host networks to declare as external
            addedNetworks: [],
            externalNetworks: [],
            envAdditions: {},
            copied: false,
            // An empty name only shows as an error once the field has been left
            nameTouched: false,
            restartPolicies: RESTART_POLICIES,
            dependencyConditions: DEPENDENCY_CONDITIONS,
            networkModes: NETWORK_MODES,
            modes: [
                { value: "form",
                    label: "Form" },
                { value: "split",
                    label: "Split" },
                { value: "yaml",
                    label: "YAML" },
            ],
        };
    },
    computed: {
        isNew() {
            return this.serviceName === null;
        },
        avatarLetter() {
            return (this.form?.name.trim() || "+").charAt(0).toUpperCase();
        },
        modKey() {
            return /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";
        },
        statusClass() {
            if (this.status === "running" || this.status === "healthy") {
                return "ok";
            }
            if (this.status === "unhealthy" || this.status === "exited") {
                return "bad";
            }
            return "";
        },
        yamlExtensions() {
            return [ this.$root.isDark ? dracula : tomorrow, yamlLanguage() ];
        },
        sections() {
            const f = this.form;
            return [
                { id: "general",
                    label: "General",
                    icon: "cube",
                    count: () => 0 },
                { id: "ports",
                    label: "Ports",
                    icon: "plug",
                    count: () => f.ports.length },
                { id: "storage",
                    label: "Storage",
                    icon: "hard-drive",
                    count: () => f.volumes.length },
                { id: "environment",
                    label: "Environment",
                    icon: "list",
                    count: () => f.env.length },
                { id: "networks",
                    label: "Networks",
                    icon: "network-wired",
                    count: () => (f.networkMode ? 0 : f.networks.length) },
                { id: "depends",
                    label: "Depends on",
                    icon: "link",
                    count: () => f.dependsOn.length },
                { id: "health",
                    label: "Healthcheck",
                    icon: "heartbeat",
                    group: "Advanced",
                    count: () => 0 },
                { id: "resources",
                    label: "Resources",
                    icon: "tachometer-alt",
                    count: () => 0 },
                { id: "labels",
                    label: "Labels",
                    icon: "tag",
                    count: () => f.labels.length },
                { id: "runtime",
                    label: "Runtime & user",
                    icon: "cog",
                    count: () => 0 },
            ];
        },
        builtService() {
            return buildService(this.base, this.form);
        },
        otherServiceNames() {
            return Object.keys(this.services || {}).filter(n => n !== this.serviceName);
        },
        issues() {
            if (!this.form) {
                return [];
            }
            const issues = validateForm(this.form, {
                isNew: this.isNew,
                originalName: this.serviceName || "",
                serviceNames: Object.keys(this.services || {}),
                otherPorts: publishedPorts(this.services, this.serviceName),
            });
            if (this.yamlError) {
                issues.unshift({ level: "error",
                    section: "general",
                    message: "YAML: " + this.yamlError });
            }
            return issues;
        },
        visibleIssues() {
            const order = { error: 0,
                warning: 1,
                info: 2 };
            return [ ...this.issues ].sort((a, b) => order[a.level] - order[b.level]).slice(0, 6);
        },
        errorCount() {
            return this.issues.filter(i => i.level === "error").length;
        },
        canApply() {
            return this.errorCount === 0;
        },
        changeCount() {
            if (!this.form) {
                return 0;
            }
            if (this.isNew) {
                return 0;
            }
            const next = this.builtService;
            const keys = new Set([ ...Object.keys(this.original), ...Object.keys(next) ]);
            let count = 0;
            for (const key of keys) {
                if (!deepEqual(this.original[key], next[key])) {
                    count++;
                }
            }
            if (this.form.name.trim() !== this.serviceName) {
                count++;
            }
            return count + Object.keys(this.envAdditions).length;
        },
        isDirty() {
            if (!this.form) {
                return false;
            }
            if (this.isNew) {
                return !deepEqual(this.builtService, this.original) || this.form.name.trim() !== "";
            }
            return this.changeCount > 0;
        },
        previewYaml() {
            const name = this.form.name.trim() || "service";
            return stringifyYAML({ [name]: this.builtService }, { lineWidth: 0 });
        },
        previewLines() {
            const before = new Map();
            for (const line of this.originalYaml.split("\n")) {
                before.set(line, (before.get(line) || 0) + 1);
            }
            return this.previewYaml.replace(/\n$/, "").split("\n").map((text) => {
                const left = before.get(text) || 0;
                if (left > 0) {
                    before.set(text, left - 1);
                }
                return { ...tokenizeLine(text),
                    changed: left === 0 };
            });
        },
        imageTag() {
            const image = this.form.image.trim();
            if (!image || image.includes("$")) {
                return "";
            }
            const digest = image.indexOf("@");
            if (digest >= 0) {
                return "digest";
            }
            const last = image.split("/").pop();
            const colon = last.indexOf(":");
            return colon >= 0 ? last.slice(colon + 1) : "";
        },
        imageSuggestions() {
            const set = new Set();
            for (const service of Object.values(this.services || {})) {
                if (service?.image) {
                    set.add(service.image);
                }
            }
            return [ ...set ];
        },
        knownRestart() {
            return RESTART_POLICIES.some(p => p.value === this.form.restart);
        },
        defaultContainerName() {
            const name = this.form.name.trim() || "service";
            return `${this.stackName || "stack"}-${name}-1`;
        },
        envVars() {
            const vars = {};
            for (const line of (this.envFile || "").split(/\r?\n/)) {
                const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/.exec(line);
                if (m) {
                    vars[m[1]] = m[2];
                }
            }
            return { ...vars,
                ...this.envAdditions };
        },
        envSummary() {
            const total = this.form.env.length;
            const fromEnv = this.form.env.filter(r => /\$\{?[A-Za-z_]/.test(r.value)).length;
            if (total === 0) {
                return "Variables passed to the container";
            }
            let text = `${total} ${total === 1 ? "variable" : "variables"}`;
            if (fromEnv) {
                text += ` · ${fromEnv} from .env`;
            }
            return text;
        },
        networkModeChoice() {
            const mode = this.form.networkMode;
            if (NETWORK_MODES.some(m => m.value === mode && m.value !== "other")) {
                return mode;
            }
            return "other";
        },
        networkOptions() {
            const options = [];
            const seen = new Set();
            const push = (name, extra = {}) => {
                if (name && !seen.has(name)) {
                    seen.add(name);
                    options.push({ name,
                        ...extra });
                }
            };
            for (const n of this.composeNetworks) {
                push(n);
            }
            for (const n of this.form.networks) {
                push(n.name, { isNew: this.addedNetworks.includes(n.name) });
            }
            for (const n of this.addedNetworks) {
                push(n, { isNew: true });
            }
            for (const n of this.hostNetworks) {
                push(n, { external: true });
            }
            return options;
        },
        dependencyOptions() {
            const names = new Set(this.otherServiceNames);
            for (const d of this.form.dependsOn) {
                names.add(d.name);
            }
            names.delete(this.form.name.trim());
            return [ ...names ];
        },
        newNamedVolumes() {
            return this.form.volumes
                .filter(v => volumeKind(v) === "named" && !v.source.includes("$"))
                .map(v => v.source.trim())
                .filter((name, i, all) => all.indexOf(name) === i)
                .filter(name => !this.composeVolumes.includes(name));
        },
        pasteCount() {
            return splitPasted(this.paste.text).length;
        },
    },
    watch: {
        open: {
            immediate: true,
            handler(value) {
                if (value) {
                    this.init();
                    window.addEventListener("keydown", this.onKeydown);
                    if (this.isNew) {
                        this.focusName();
                    }
                } else {
                    window.removeEventListener("keydown", this.onKeydown);
                }
            },
        },
        // On narrow screens the nav is a horizontal strip: keep the current section in view
        activeSection(id) {
            const item = this.$el?.ownerDocument?.querySelector(`.se-nav [data-nav="${id}"]`);
            const nav = item?.parentElement;
            if (item && nav && nav.scrollWidth > nav.clientWidth) {
                nav.scrollTo({ left: item.offsetLeft - 12,
                    behavior: "smooth" });
            }
        },
    },
    beforeUnmount() {
        window.removeEventListener("keydown", this.onKeydown);
    },
    methods: {
        volumeKind,
        init() {
            const source = this.isNew ? { restart: "unless-stopped" } : clone(this.services?.[this.serviceName] || {});
            this.base = source;
            this.original = clone(source);
            this.form = parseServiceForm(this.serviceName || "", source);
            this.originalYaml = this.isNew ? "" : stringifyYAML({ [this.serviceName]: source }, { lineWidth: 0 });
            this.yamlError = "";
            this.paste = { section: "",
                text: "" };
            this.addedNetworks = [];
            this.externalNetworks = [];
            this.envAdditions = {};
            this.newNetworkName = "";
            this.activeSection = "general";
            this.nameTouched = false;

            let mode = window.innerWidth >= 1200 ? "split" : "form";
            try {
                const saved = localStorage.getItem(MODE_STORAGE_KEY);
                if (saved === "form" || (saved === "split" && window.innerWidth >= 1200)) {
                    mode = saved;
                }
            } catch {
                // storage unavailable: use the default
            }
            this.mode = mode;

        },

        // Focus the name of a new service once the dialog has finished opening
        focusName(tries = 0) {
            setTimeout(() => {
                const input = this.$refs.nameInput;
                if (!this.open || !input) {
                    return;
                }
                if (input.offsetParent && document.activeElement !== input) {
                    input.focus();
                }
                if (tries < 8) {
                    this.focusName(tries + 1);
                }
            }, 60);
        },

        setMode(mode) {
            if (mode === this.mode) {
                return;
            }
            if (mode === "yaml") {
                this.yamlText = stringifyYAML(this.builtService, { lineWidth: 0 });
                this.yamlError = "";
            } else if (this.mode === "yaml" && this.yamlError) {
                this.$root.toastError("Fix the YAML before switching back to the form");
                return;
            }
            this.mode = mode;
            if (mode !== "yaml") {
                try {
                    localStorage.setItem(MODE_STORAGE_KEY, mode);
                } catch {
                    // not remembered
                }
            }
        },

        onYamlInput(text) {
            let parsed;
            try {
                parsed = text.trim() ? parseYAML(text) : {};
            } catch (e) {
                this.yamlError = e.message.split("\n")[0];
                return;
            }
            if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
                this.yamlError = "The service must be a mapping of keys";
                return;
            }
            this.yamlError = "";
            // The YAML becomes the new base, so keys the form does not know are kept
            const name = this.form.name;
            this.base = parsed;
            this.form = parseServiceForm(name, parsed);
        },

        onMainScroll() {
            const main = this.$refs.main;
            if (!main) {
                return;
            }
            const top = main.getBoundingClientRect().top;
            let current = "general";
            for (const el of main.querySelectorAll("[data-section]")) {
                if (el.getBoundingClientRect().top - top <= 80) {
                    current = el.dataset.section;
                }
            }
            if (main.scrollTop + main.clientHeight >= main.scrollHeight - 4) {
                const all = main.querySelectorAll("[data-section]");
                current = all[all.length - 1].dataset.section;
            }
            this.activeSection = current;
        },

        scrollToSection(id) {
            if (this.mode === "yaml") {
                if (this.yamlError) {
                    return;
                }
                this.setMode(window.innerWidth >= 1200 ? "split" : "form");
            }
            this.$nextTick(() => {
                const el = this.$refs.main?.querySelector(`[data-section="${id}"]`);
                if (el) {
                    this.$refs.main.scrollTo({ top: el.offsetTop - 16,
                        behavior: "smooth" });
                    this.activeSection = id;
                }
            });
        },

        sectionLevel(id) {
            const levels = this.issues.filter(i => i.section === id).map(i => i.level);
            if (levels.includes("error")) {
                return "error";
            }
            if (levels.includes("warning")) {
                return "warning";
            }
            return "";
        },

        sectionIssueTitle(id) {
            return this.issues.filter(i => i.section === id).map(i => i.message).join("\n");
        },

        fieldIssue(section, field, rowId) {
            if (section === "general" && field === "name" && !this.form.name.trim() && !this.nameTouched) {
                return undefined;
            }
            return this.issues.find(i => i.section === section && i.field === field && i.rowId === rowId);
        },

        fieldClass(section, field, rowId) {
            const issue = this.fieldIssue(section, field, rowId);
            return issue ? "is-" + issue.level : "";
        },

        fieldMessage(section, field) {
            return this.fieldIssue(section, field, undefined)?.message || "";
        },

        rowMessages(section, rowId) {
            return this.issues.filter(i => i.section === section && i.rowId === rowId);
        },

        sectionMessages(section, includeFields = false) {
            return this.issues.filter(i => i.section === section && i.rowId === undefined && (includeFields || !i.field));
        },

        rawSummary(raw) {
            return JSON.stringify(raw).replace(/"/g, "").slice(0, 80);
        },

        portLink(row) {
            if (!row.host.trim() || row.host.includes("$") || !/^\d/.test(row.host.trim())) {
                return null;
            }
            try {
                const spec = (row.hostIp ? row.hostIp + ":" : "") + row.host.trim() + ":" + (row.container.trim() || "0") + "/" + row.protocol;
                const parsed = parseDockerPort(spec, this.hostname || location.hostname);
                return { url: parsed.url,
                    display: ":" + row.host.trim() };
            } catch {
                return null;
            }
        },

        volumeKindLabel(row) {
            return { bind: "Bind",
                named: "Volume",
                anonymous: "Anon.",
                long: "Long" }[volumeKind(row)];
        },

        isReadOnly(row) {
            return row.mode.split(",").includes("ro");
        },

        setReadOnly(row, value) {
            const options = row.mode.split(",").map(s => s.trim()).filter(s => s && s !== "ro" && s !== "rw");
            if (value) {
                options.unshift("ro");
            }
            row.mode = options.join(",");
        },

        addPort() {
            const id = newRowId();
            this.form.ports.push({ id,
                hostIp: "",
                host: "",
                container: "",
                protocol: "tcp" });
            this.focusRow(id);
        },

        addVolume() {
            const id = newRowId();
            this.form.volumes.push({ id,
                source: "",
                target: "",
                mode: "" });
            this.focusRow(id);
        },

        addKeyValue(rows) {
            rows.push({ id: newRowId(),
                key: "",
                value: "",
                hasValue: true });
        },

        removeRow(rows, row) {
            const index = rows.indexOf(row);
            if (index >= 0) {
                rows.splice(index, 1);
            }
        },

        focusRow(id) {
            this.$nextTick(() => {
                this.$refs.main?.querySelector(`[data-row="${id}"] input`)?.focus();
            });
        },

        togglePaste(section) {
            this.paste = this.paste.section === section ? { section: "",
                text: "" } : { section,
                text: "" };
        },

        applyPaste() {
            const entries = splitPasted(this.paste.text);
            if (this.paste.section === "ports") {
                for (const entry of entries) {
                    const row = parsePort(entry);
                    delete row.origSig;
                    this.form.ports.push(row);
                }
            } else if (this.paste.section === "storage") {
                for (const entry of entries) {
                    const row = parseVolume(entry);
                    delete row.origSig;
                    this.form.volumes.push(row);
                }
            } else if (this.paste.section === "environment") {
                const rows = parseKeyValues(entries.filter(line => !line.startsWith("#"))).rows;
                for (const row of rows) {
                    delete row.origSig;
                    const existing = this.form.env.find(r => r.key === row.key);
                    if (existing) {
                        existing.value = row.value;
                        existing.hasValue = row.hasValue;
                    } else {
                        this.form.env.push(row);
                    }
                }
            }
            this.paste = { section: "",
                text: "" };
        },

        moveToEnv(row) {
            let name = row.key.trim();
            const vars = this.envVars;
            if (name in vars && vars[name] !== row.value) {
                name = `${this.form.name.trim().toUpperCase().replace(/[^A-Z0-9]/g, "_")}_${name}`;
            }
            if (!(name in vars)) {
                this.envAdditions = { ...this.envAdditions,
                    [name]: row.value };
            }
            row.value = "${" + name + "}";
            row.hasValue = true;
        },

        setNetworkMode(value) {
            if (value === "other") {
                if (this.networkModeChoice !== "other") {
                    this.form.networkMode = "service:";
                }
                return;
            }
            this.form.networkMode = value;
        },

        hasNetwork(name) {
            return this.form.networks.some(n => n.name === name);
        },

        toggleNetwork(net) {
            const index = this.form.networks.findIndex(n => n.name === net.name);
            if (index >= 0) {
                this.form.networks.splice(index, 1);
                this.externalNetworks = this.externalNetworks.filter(n => n !== net.name);
            } else {
                this.form.networks.push({ name: net.name,
                    config: null });
                if (net.external) {
                    this.externalNetworks.push(net.name);
                }
            }
        },

        addNewNetwork() {
            const name = this.newNetworkName.trim();
            if (!name) {
                return;
            }
            if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(name)) {
                this.$root.toastError("Network names can only use letters, digits, '_', '.' and '-'");
                return;
            }
            if (!this.composeNetworks.includes(name) && !this.hostNetworks.includes(name) && !this.addedNetworks.includes(name)) {
                this.addedNetworks.push(name);
            }
            if (!this.hasNetwork(name)) {
                this.form.networks.push({ name,
                    config: null });
            }
            this.newNetworkName = "";
        },

        dependency(name) {
            return this.form.dependsOn.find(d => d.name === name);
        },

        toggleDependency(name, checked) {
            if (checked) {
                if (!this.dependency(name)) {
                    this.form.dependsOn.push({ name,
                        condition: "",
                        extra: {} });
                }
            } else {
                this.form.dependsOn = this.form.dependsOn.filter(d => d.name !== name);
            }
        },

        async copyYaml() {
            try {
                await navigator.clipboard.writeText(this.previewYaml);
                this.copied = true;
                setTimeout(() => {
                    this.copied = false;
                }, 1500);
            } catch {
                this.$root.toastError("Could not copy to the clipboard");
            }
        },

        onKeydown(event) {
            if (event.key === "Escape" && !event.defaultPrevented) {
                // Let an open <select> or the YAML editor's own popups handle Esc first
                if (event.target?.tagName === "SELECT") {
                    return;
                }
                event.preventDefault();
                this.requestClose();
            } else if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                if (this.canApply && this.canDeploy) {
                    this.apply(true);
                }
            }
        },

        requestClose() {
            if (this.isDirty && !confirm("Discard the changes to this service?")) {
                return;
            }
            this.$emit("update:open", false);
        },

        removeService() {
            if (!confirm(`Remove the service “${this.serviceName}” from the stack?`)) {
                return;
            }
            this.$emit("remove", this.serviceName);
            this.$emit("update:open", false);
        },

        apply(deploy) {
            if (!this.canApply) {
                return;
            }
            const service = this.builtService;
            const networks = service.network_mode ? [] : this.form.networks.map(n => n.name);
            this.$emit("apply", {
                originalName: this.serviceName,
                name: this.form.name.trim(),
                service,
                networks: networks.map(name => ({ name,
                    external: this.externalNetworks.includes(name) })),
                namedVolumes: this.newNamedVolumes,
                envAdditions: this.envAdditions,
                deploy,
            });
            this.$emit("update:open", false);
        },
    },
});
</script>

<style lang="scss">
// The modal is teleported to <body>, so its frame is styled globally
.service-editor-modal {
    @media (min-width: 992px) {
        .modal-dialog.modal-xl {
            max-width: min(1440px, calc(100vw - 48px));
        }
    }

    .modal-content {
        background: var(--se-bg);
        border: 1px solid var(--se-line2);
        border-radius: 16px;
        box-shadow: 0 30px 80px rgba(0, 0, 0, 0.45);
        overflow: hidden;
    }

    @media (max-width: 991.98px) {
        .modal-content {
            border: 0;
            border-radius: 0;
        }
    }
}

:root, .light {
    --se-bg: #ffffff;
    --se-bg2: #f6f7f9;
    --se-field: #ffffff;
    --se-head: #f1f3f6;
    --se-line: #e3e6eb;
    --se-line2: #d3d8df;
    --se-fg: #1d232b;
    --se-mute: #5f6b7a;
    --se-dim: #8a95a3;
    --se-pri: #2f6fd6;
    --se-pri-soft: rgba(47, 111, 214, 0.1);
    --se-ok: #1d8a57;
    --se-warn: #a86a06;
    --se-bad: #c93a3e;
    --se-code-key: #2f6fd6;
    --se-code-str: #1d7a4a;
    --se-code-num: #a86a06;
}

.dark {
    --se-bg: #14171c;
    --se-bg2: #0f1318;
    --se-field: #0b0e13;
    --se-head: #11161d;
    --se-line: #262c36;
    --se-line2: #303846;
    --se-fg: #dce3eb;
    --se-mute: #8696a8;
    --se-dim: #5d6878;
    --se-pri: #6ea8fe;
    --se-pri-soft: rgba(110, 168, 254, 0.12);
    --se-ok: #5bd69a;
    --se-warn: #f0b35a;
    --se-bad: #f2777a;
    --se-code-key: #8cc4ff;
    --se-code-str: #a9e3b9;
    --se-code-num: #f0b35a;
}
</style>

<style scoped lang="scss">
.se {
    color: var(--se-fg);
    display: grid;
    font-size: 13px;
    grid-template-rows: auto minmax(0, 1fr) auto;
    height: min(860px, calc(100vh - 56px));

    .mono, code, kbd {
        font-family: "JetBrains Mono", SFMono-Regular, Menlo, Consolas, monospace;
    }

    code {
        background: none;
        color: inherit;
        font-size: 0.92em;
        padding: 0;
    }

    kbd {
        background: transparent;
        border: 1px solid currentColor;
        border-bottom-width: 2px;
        border-radius: 4px;
        color: inherit;
        font-size: 10.5px;
        margin-left: 6px;
        opacity: 0.6;
        padding: 0 4px;
    }
}

@media (max-width: 991.98px) {
    .se {
        height: 100vh;
        height: 100dvh;
    }
}

.se-spacer {
    flex: 1;
}

/* header */
.se-header {
    align-items: center;
    border-bottom: 1px solid var(--se-line);
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    padding: 16px 20px;
}

.se-avatar {
    background: linear-gradient(135deg, #1f3b5c, #2a5d8f);
    border-radius: 10px;
    color: #cfe3ff;
    display: grid;
    flex: none;
    font-size: 16px;
    font-weight: 700;
    height: 40px;
    place-items: center;
    width: 40px;
}

.se-title {
    min-width: 0;

    h2 {
        font-size: 17px;
        font-weight: 600;
        margin: 0;

        code {
            color: var(--se-pri);
            margin-left: 6px;
        }
    }
}

.se-crumb {
    color: var(--se-mute);
    font-size: 12px;

    .sep {
        margin: 0 6px;
    }
}

.se-pill {
    align-items: center;
    border: 1px solid var(--se-line2);
    border-radius: 99px;
    color: var(--se-mute);
    display: inline-flex;
    font-size: 11px;
    gap: 6px;
    padding: 3px 9px;

    .dot {
        background: currentColor;
        border-radius: 50%;
        height: 7px;
        width: 7px;
    }

    &.ok {
        background: color-mix(in srgb, var(--se-ok) 10%, transparent);
        border-color: color-mix(in srgb, var(--se-ok) 40%, transparent);
        color: var(--se-ok);
    }

    &.bad {
        background: color-mix(in srgb, var(--se-bad) 10%, transparent);
        border-color: color-mix(in srgb, var(--se-bad) 40%, transparent);
        color: var(--se-bad);
    }

    &.warn {
        background: color-mix(in srgb, var(--se-warn) 10%, transparent);
        border-color: color-mix(in srgb, var(--se-warn) 40%, transparent);
        color: var(--se-warn);
    }
}

.se-seg {
    background: var(--se-bg2);
    border: 1px solid var(--se-line);
    border-radius: 9px;
    display: flex;
    padding: 3px;

    button {
        background: transparent;
        border: 0;
        border-radius: 6px;
        color: var(--se-mute);
        font-size: 12px;
        padding: 5px 12px;

        &.on {
            background: var(--se-pri-soft);
            color: var(--se-fg);
        }

        &:focus-visible {
            outline: 2px solid var(--se-pri);
        }
    }

    &.small button {
        font-size: 11px;
        padding: 3px 9px;
    }
}

.se-icon-btn {
    background: transparent;
    border: 1px solid var(--se-line);
    border-radius: 8px;
    color: var(--se-mute);
    height: 32px;
    width: 32px;

    &:hover {
        color: var(--se-fg);
    }
}

/* body */
.se-body {
    display: grid;
    grid-template-columns: 200px minmax(0, 1fr);
    min-height: 0;

    &.mode-split {
        grid-template-columns: 200px minmax(0, 1fr) minmax(320px, 400px);
    }

    &.mode-yaml {
        grid-template-columns: minmax(0, 1fr);
    }
}

.se-nav {
    border-right: 1px solid var(--se-line);
    display: flex;
    flex-direction: column;
    gap: 2px;
    overflow-y: auto;
    padding: 14px 10px;
}

.se-nav-group {
    color: var(--se-dim);
    font-size: 10px;
    letter-spacing: 0.08em;
    padding: 14px 11px 6px;
    text-transform: uppercase;
}

.se-nav-item {
    align-items: center;
    background: transparent;
    border: 0;
    border-radius: 8px;
    color: var(--se-mute);
    display: flex;
    gap: 10px;
    padding: 8px 11px;
    text-align: left;

    .ic {
        opacity: 0.75;
    }

    .label {
        flex: 1;
        white-space: nowrap;
    }

    .count {
        background: var(--se-bg2);
        border-radius: 99px;
        color: var(--se-dim);
        font-size: 11px;
        padding: 0 7px;
    }

    .flag {
        border-radius: 50%;
        height: 8px;
        width: 8px;

        &.error { background: var(--se-bad); }
        &.warning { background: var(--se-warn); }
    }

    &:hover {
        color: var(--se-fg);
    }

    &.on {
        background: var(--se-pri-soft);
        box-shadow: inset 2px 0 0 var(--se-pri);
        color: var(--se-fg);
    }
}

.se-main {
    display: flex;
    flex-direction: column;
    gap: 16px;
    overflow-y: auto;
    padding: 18px 22px 40vh;
    position: relative;
}

.se-sec {
    background: var(--se-bg2);
    border: 1px solid var(--se-line);
    border-radius: 12px;
    padding: 16px 18px;
    scroll-margin-top: 16px;
}

.se-sec-head {
    align-items: baseline;
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    margin-bottom: 12px;

    h3 {
        font-size: 13.5px;
        font-weight: 600;
        margin: 0;
    }

    small {
        color: var(--se-mute);
        font-size: 11.5px;
    }
}

.se-grid {
    display: grid;
    gap: 14px;
}

.se-grid-general {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.6fr);
}

.se-grid-2 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
}

.se-grid-4 {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    margin-top: 14px;
}

.se-field {
    margin-top: 14px;

    &.mt-0 {
        margin-top: 0;
    }
}

.se-label {
    color: var(--se-mute);
    display: block;
    font-size: 11.5px;
    margin-bottom: 6px;

    i {
        color: var(--se-dim);
        font-style: normal;
        margin-left: 4px;
    }
}

.se-input,
.se-cell {
    background: var(--se-field);
    border: 1px solid var(--se-line2);
    border-radius: 8px;
    color: var(--se-fg);
    font-size: 13px;
    height: 36px;
    min-width: 0;
    padding: 0 11px;
    width: 100%;

    &.mono {
        font-size: 12.5px;
    }

    &::placeholder {
        color: var(--se-dim);
    }

    &:focus {
        border-color: var(--se-pri);
        box-shadow: 0 0 0 3px var(--se-pri-soft);
        outline: none;
    }

    &.is-error {
        border-color: color-mix(in srgb, var(--se-bad) 70%, transparent);
        color: var(--se-bad);
    }

    &.is-warning {
        border-color: color-mix(in srgb, var(--se-warn) 60%, transparent);
    }
}

textarea.se-input {
    height: auto;
    padding: 8px 11px;
    resize: vertical;
}

.se-cell {
    border-color: var(--se-line);
    border-radius: 6px;
    height: 30px;
    padding: 0 9px;
}

select.se-cell {
    appearance: auto;
    font-size: 12px;
}

.se-input-wrap {
    position: relative;

    .se-input {
        padding-right: 120px;
    }
}

.se-input-badge {
    background: color-mix(in srgb, var(--se-ok) 12%, transparent);
    border-radius: 5px;
    color: var(--se-ok);
    font-family: "JetBrains Mono", monospace;
    font-size: 11px;
    max-width: 105px;
    overflow: hidden;
    padding: 2px 6px;
    position: absolute;
    right: 8px;
    text-overflow: ellipsis;
    top: 50%;
    transform: translateY(-50%);
    white-space: nowrap;
}

.se-hint {
    color: var(--se-dim);
    font-size: 11.5px;
    margin-top: 8px;
}

.se-field-msg {
    color: var(--se-dim);
    font-size: 11.5px;
    margin-top: 6px;

    &.is-error { color: var(--se-bad); }
    &.is-warning { color: var(--se-warn); }
}

.se-link {
    background: none;
    border: 0;
    color: var(--se-pri);
    font-size: 12px;
    padding: 0;

    &:hover {
        text-decoration: underline;
    }
}

.se-chips {
    align-items: center;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}

.se-chip {
    align-items: center;
    background: var(--se-field);
    border: 1px solid var(--se-line2);
    border-radius: 8px;
    color: var(--se-mute);
    display: inline-flex;
    font-size: 12px;
    gap: 4px;
    padding: 6px 12px;

    &:hover {
        color: var(--se-fg);
    }

    &.on {
        background: var(--se-pri-soft);
        border-color: var(--se-pri);
        color: var(--se-fg);
    }

    &.net {
        font-family: "JetBrains Mono", monospace;
        font-size: 12px;
    }
}

.se-chip-note {
    color: var(--se-dim);
    font-size: 11.5px;
    margin-left: 4px;
}

.se-tag {
    background: var(--se-bg2);
    border-radius: 4px;
    color: var(--se-dim);
    font-family: inherit;
    font-size: 10px;
    margin-left: 4px;
    padding: 0 5px;
}

.se-inline-input {
    height: 32px;
    width: 180px;
}

.se-new-net {
    display: inline-flex;
}

/* tables */
.se-table {
    border: 1px solid var(--se-line);
    border-radius: 9px;
    overflow: hidden;
}

.se-tr {
    align-items: center;
    border-top: 1px solid var(--se-line);
    display: grid;
    gap: 10px;
    min-height: 44px;
    padding: 6px 10px;

    &:first-child {
        border-top: 0;
    }
}

.se-th {
    background: var(--se-head);
    color: var(--se-dim);
    font-size: 10.5px;
    letter-spacing: 0.06em;
    min-height: 30px;
    text-transform: uppercase;
}

.ports .se-tr:not(.se-tr-raw) {
    grid-template-columns: minmax(0, 1.1fr) 16px minmax(0, 1fr) 88px minmax(0, 0.9fr) 28px;
}

.volumes .se-tr:not(.se-tr-raw) {
    grid-template-columns: 64px minmax(0, 1.2fr) 16px minmax(0, 1fr) 64px 28px;
}

.se-tr-raw {
    grid-template-columns: minmax(0, 1fr) 28px;
}

.se-cell-wrap {
    display: flex;
    gap: 6px;
    min-width: 0;

    .ip {
        flex: 1.4;
    }
}

.se-raw {
    color: var(--se-mute);
    font-size: 12px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.se-arrow {
    color: var(--se-dim);
    font-size: 11px;
    text-align: center;
}

.se-rm {
    background: transparent;
    border: 0;
    border-radius: 6px;
    color: var(--se-dim);
    height: 28px;
    width: 28px;

    &:hover {
        background: color-mix(in srgb, var(--se-bad) 12%, transparent);
        color: var(--se-bad);
    }
}

.se-tr .se-port-link {
    color: var(--se-pri);
    font-size: 11.5px;
    overflow: hidden;
    text-decoration: none;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.se-muted {
    color: var(--se-dim);
}

.se-row-msg {
    color: var(--se-mute);
    font-size: 11.5px;
    padding: 0 12px 8px;

    &.error { color: var(--se-bad); }
    &.warning { color: var(--se-warn); }
    &.info { color: var(--se-mute); }

    .se-sec > & {
        padding: 8px 0 0;
    }
}

.se-add {
    align-items: center;
    background: color-mix(in srgb, var(--se-pri) 4%, transparent);
    border: 0;
    border-top: 1px dashed var(--se-line2);
    color: var(--se-pri);
    display: flex;
    font-size: 12px;
    gap: 8px;
    padding: 10px 12px;
    width: 100%;

    &:first-child {
        border-top: 0;
    }

    &:hover {
        background: var(--se-pri-soft);
    }
}

.se-kind {
    border-radius: 5px;
    font-size: 10.5px;
    padding: 3px 0;
    text-align: center;

    &.bind {
        background: color-mix(in srgb, var(--se-warn) 14%, transparent);
        color: var(--se-warn);
    }

    &.named {
        background: var(--se-pri-soft);
        color: var(--se-pri);
    }

    &.anonymous, &.long {
        background: var(--se-head);
        color: var(--se-mute);
    }
}

.se-switch {
    cursor: pointer;
    display: inline-block;
    height: 18px;
    position: relative;
    width: 32px;

    input {
        opacity: 0;
        position: absolute;
    }

    .track {
        background: var(--se-line2);
        border-radius: 99px;
        inset: 0;
        position: absolute;
        transition: background 0.15s;

        &::after {
            background: #fff;
            border-radius: 50%;
            content: "";
            height: 14px;
            left: 2px;
            position: absolute;
            top: 2px;
            transition: left 0.15s;
            width: 14px;
        }
    }

    input:checked + .track {
        background: var(--se-pri);

        &::after {
            left: 16px;
        }
    }

    input:focus-visible + .track {
        outline: 2px solid var(--se-pri);
        outline-offset: 2px;
    }
}

.se-paste {
    align-items: flex-start;
    display: flex;
    gap: 10px;
    margin-bottom: 12px;

    .btn {
        flex: none;
    }
}

.se-empty {
    color: var(--se-dim);
    font-size: 12px;
}

.se-deps {
    display: grid;
    gap: 8px;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
}

.se-dep {
    align-items: center;
    background: var(--se-field);
    border: 1px solid var(--se-line);
    border-radius: 9px;
    display: flex;
    gap: 10px;
    justify-content: space-between;
    min-height: 44px;
    padding: 6px 10px;

    &.on {
        border-color: color-mix(in srgb, var(--se-pri) 50%, transparent);
    }
}

.se-check {
    align-items: center;
    cursor: pointer;
    display: inline-flex;
    gap: 8px;
    margin: 0;

    input {
        accent-color: var(--se-pri);
        height: 15px;
        width: 15px;
    }

    i {
        color: var(--se-dim);
        font-style: normal;
    }

    &.small {
        color: var(--se-mute);
        font-size: 12px;
    }

    &.danger input:checked + span {
        color: var(--se-bad);
    }
}

.se-toggles {
    display: grid;
    gap: 10px;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin-top: 16px;
}

/* YAML mode */
.se-yaml-mode {
    display: flex;
    flex-direction: column;
    min-height: 0;
}

.se-yaml-head {
    align-items: center;
    border-bottom: 1px solid var(--se-line);
    color: var(--se-mute);
    display: flex;
    font-size: 12px;
    gap: 16px;
    justify-content: space-between;
    padding: 10px 20px;

    .ok { color: var(--se-ok); }
    .err { color: var(--se-bad); }
}

.se-codemirror {
    flex: 1;
    min-height: 0;
    overflow: auto;

    :deep(.cm-editor) {
        font-size: 13px;
        min-height: 100%;
    }
}

/* preview */
.se-preview {
    background: var(--se-field);
    border-left: 1px solid var(--se-line);
    display: flex;
    flex-direction: column;
    min-height: 0;
    min-width: 0;
}

.se-preview-head {
    align-items: center;
    border-bottom: 1px solid var(--se-line);
    display: flex;
    gap: 10px;
    padding: 13px 16px;

    b {
        font-size: 12.5px;
        font-weight: 600;
    }

    .file {
        color: var(--se-mute);
        font-family: "JetBrains Mono", monospace;
        font-size: 11px;
    }
}

.se-code {
    color: var(--se-fg);
    flex: 1;
    font-family: "JetBrains Mono", SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12px;
    line-height: 1.7;
    margin: 0;
    min-height: 0;
    overflow: auto;
    padding: 12px 0;

    .line {
        display: block;
        padding: 0 16px 0 0;
        white-space: pre;

        &.changed {
            background: color-mix(in srgb, var(--se-ok) 9%, transparent);
            box-shadow: inset 2px 0 0 var(--se-ok);
        }
    }

    .ln {
        color: var(--se-dim);
        display: inline-block;
        margin-right: 14px;
        opacity: 0.6;
        text-align: right;
        user-select: none;
        width: 34px;
    }

    .t-key { color: var(--se-code-key); }
    .t-str { color: var(--se-code-str); }
    .t-num { color: var(--se-code-num); }
    .t-dash, .t-punct { color: var(--se-mute); }
    .t-comment { color: var(--se-dim); }
}

.se-checks {
    border-top: 1px solid var(--se-line);
    display: flex;
    flex-direction: column;
    gap: 2px;
    max-height: 40%;
    overflow-y: auto;
    padding: 10px 10px;
}

.se-check-row {
    align-items: flex-start;
    background: transparent;
    border: 0;
    border-radius: 6px;
    color: var(--se-mute);
    display: flex;
    font-size: 11.5px;
    gap: 8px;
    padding: 4px 6px;
    text-align: left;

    &:hover:not(.ok) {
        background: var(--se-bg2);
    }

    .mark {
        border-radius: 50%;
        display: grid;
        flex: none;
        font-size: 9px;
        height: 17px;
        place-items: center;
        width: 17px;
    }

    &.ok .mark {
        background: color-mix(in srgb, var(--se-ok) 16%, transparent);
        color: var(--se-ok);
    }

    &.error .mark {
        background: color-mix(in srgb, var(--se-bad) 16%, transparent);
        color: var(--se-bad);
    }

    &.warning .mark {
        background: color-mix(in srgb, var(--se-warn) 16%, transparent);
        color: var(--se-warn);
    }

    &.info .mark {
        background: var(--se-pri-soft);
        color: var(--se-pri);
    }
}

/* footer */
.se-footer {
    align-items: center;
    background: var(--se-head);
    border-top: 1px solid var(--se-line);
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    padding: 12px 20px;

    .btn {
        align-items: center;
        display: inline-flex;

        &:disabled {
            filter: saturate(0.4);
            opacity: 0.45;
        }
    }
}

.se-footer-note {
    color: var(--se-mute);
    font-size: 12px;

    &.err {
        color: var(--se-bad);
    }
}

.se-danger-label {
    margin-left: 6px;
}

.se-danger {
    background: transparent;
    border: 1px solid color-mix(in srgb, var(--se-bad) 40%, transparent);
    color: var(--se-bad);

    &:hover {
        background: color-mix(in srgb, var(--se-bad) 10%, transparent);
        color: var(--se-bad);
    }
}

/* narrow screens: nav becomes a scrolling strip, preview is hidden */
@media (max-width: 1199.98px) {
    .se-body.mode-split {
        grid-template-columns: 200px minmax(0, 1fr);
    }

    .se-preview,
    .hide-narrow {
        display: none !important;
    }
}

@media (max-width: 767.98px) {
    .se-header {
        padding: 12px 14px;
    }

    .se-body,
    .se-body.mode-split {
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: auto minmax(0, 1fr);
    }

    .se-nav {
        border-bottom: 1px solid var(--se-line);
        border-right: 0;
        flex-direction: row;
        overflow-x: auto;
        padding: 8px 10px;

        .se-nav-group {
            display: none;
        }

        .se-nav-item {
            flex: none;
        }
    }

    .se-main {
        padding: 14px 14px 40vh;
    }

    .se-grid-general,
    .se-grid-2,
    .se-toggles {
        grid-template-columns: minmax(0, 1fr);
    }

    .se-grid-4 {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .ports .se-tr:not(.se-tr-raw) {
        grid-template-columns: minmax(0, 1fr) 14px minmax(0, 1fr) 70px 28px;

        .se-port-link,
        > .se-muted {
            display: none;
        }
    }

    .ports .se-th span:nth-child(5) {
        display: none;
    }

    .volumes .se-tr:not(.se-tr-raw) {
        grid-template-columns: minmax(0, 1fr) 14px minmax(0, 1fr) 36px 28px;

        .se-kind {
            display: none;
        }
    }

    .volumes .se-th span:first-child {
        display: none;
    }

    .se-danger-label {
        display: none;
    }

    .se-footer {
        gap: 8px;
        padding: 10px 14px;

        .btn {
            font-size: 13px;
            padding-inline: 10px;
        }

        .se-footer-note,
        kbd {
            display: none;
        }
    }
}
</style>
