<template>
    <div class="se-table kv">
        <div v-if="rows.length" class="se-tr se-th">
            <span>Key</span><span>Value</span><span></span>
        </div>
        <template v-for="row in rows" :key="row.id">
            <div class="se-tr" :data-row="row.id">
                <input
                    :value="row.key"
                    class="se-cell mono"
                    :class="fieldClass(row, 'key')"
                    placeholder="KEY"
                    :aria-label="noun + ' name'"
                    spellcheck="false"
                    @input="update(row, 'key', $event.target.value)"
                />
                <div class="se-value">
                    <input
                        :value="row.value"
                        :type="masked(row) ? 'password' : 'text'"
                        class="se-cell mono"
                        :placeholder="row.hasValue ? 'value' : 'taken from the shell'"
                        :aria-label="noun + ' value'"
                        spellcheck="false"
                        autocomplete="off"
                        @input="update(row, 'value', $event.target.value)"
                    />
                    <span v-if="envReference(row)" class="se-ref" :class="{ missing: !envReference(row).defined }" :title="envReference(row).title">
                        {{ envReference(row).defined ? "from .env" : "not in .env" }}
                    </span>
                </div>
                <div class="se-row-actions">
                    <button v-if="sensitive(row)" type="button" class="se-rm plain" :aria-label="revealed[row.id] ? 'Hide value' : 'Show value'" @click="revealed[row.id] = !revealed[row.id]">
                        <font-awesome-icon :icon="revealed[row.id] ? 'eye-slash' : 'eye'" />
                    </button>
                    <button
                        v-if="allowEnvMove && canMove(row)"
                        type="button"
                        class="se-rm plain"
                        title="Move the value to the stack's .env file"
                        aria-label="Move value to .env"
                        @click="$emit('move-to-env', row)"
                    >
                        <font-awesome-icon icon="key" />
                    </button>
                    <button type="button" class="se-rm" :aria-label="'Remove ' + noun" @click="$emit('remove', row)">
                        <font-awesome-icon icon="times" />
                    </button>
                </div>
            </div>
            <div v-for="msg in rowMessages(row)" :key="msg.message" class="se-row-msg" :class="msg.level">
                <font-awesome-icon icon="triangle-exclamation" /> {{ msg.message }}
            </div>
        </template>
        <button type="button" class="se-add" @click="add">
            <font-awesome-icon icon="plus" /> Add {{ noun }}
        </button>
    </div>
</template>

<script>
import { defineComponent } from "vue";
import { isSensitiveKey, referencedVariable } from "../service-form";

export default defineComponent({
    props: {
        rows: {
            type: Array,
            required: true,
        },
        section: {
            type: String,
            required: true,
        },
        noun: {
            type: String,
            required: true,
        },
        issues: {
            type: Array,
            default: () => [],
        },
        // Variables defined in the stack's .env, or null to skip .env hints
        envVars: {
            type: Object,
            default: null,
        },
        allowEnvMove: {
            type: Boolean,
            default: false,
        },
    },
    emits: [ "add", "remove", "move-to-env" ],
    data() {
        return {
            revealed: {},
        };
    },
    methods: {
        update(row, field, value) {
            // Rows belong to the editor's form object, which owns them

            row[field] = value;
            if (field === "value") {

                row.hasValue = true;
            }
        },
        add() {
            this.$emit("add");
            this.$nextTick(() => {
                const inputs = this.$el.querySelectorAll(".se-tr:not(.se-th)");
                inputs[inputs.length - 1]?.querySelector("input")?.focus();
            });
        },
        sensitive(row) {
            return isSensitiveKey(row.key) && !referencedVariable(row.value) && row.value !== "";
        },
        masked(row) {
            return this.sensitive(row) && !this.revealed[row.id];
        },
        canMove(row) {
            return row.key.trim() && row.value !== "" && !row.value.includes("$");
        },
        envReference(row) {
            if (!this.envVars) {
                return null;
            }
            const name = referencedVariable(row.value);
            if (!name) {
                return null;
            }
            const defined = name in this.envVars;
            return {
                defined,
                title: defined ? `${name} is set in the stack's .env file` : `${name} is not set in the stack's .env file`,
            };
        },
        fieldClass(row, field) {
            const issue = this.issues.find(i => i.section === this.section && i.rowId === row.id && i.field === field);
            return issue ? "is-" + issue.level : "";
        },
        rowMessages(row) {
            return this.issues.filter(i => i.section === this.section && i.rowId === row.id);
        },
    },
});
</script>

<style scoped lang="scss">
// Shares the table look with the editor; these rules are the parts specific to key/value rows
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
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr) 84px;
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

.se-cell {
    background: var(--se-field);
    border: 1px solid var(--se-line);
    border-radius: 6px;
    color: var(--se-fg);
    font-family: "JetBrains Mono", SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12.5px;
    height: 30px;
    min-width: 0;
    padding: 0 9px;
    width: 100%;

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

.se-value {
    min-width: 0;
    position: relative;

    .se-cell {
        padding-right: 86px;
    }
}

.se-ref {
    color: var(--se-pri);
    font-family: "JetBrains Mono", monospace;
    font-size: 10.5px;
    pointer-events: auto;
    position: absolute;
    right: 9px;
    top: 50%;
    transform: translateY(-50%);

    &.missing {
        color: var(--se-warn);
    }
}

.se-row-actions {
    display: flex;
    justify-content: flex-end;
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

    &.plain:hover {
        background: var(--se-pri-soft);
        color: var(--se-pri);
    }
}

.se-row-msg {
    font-size: 11.5px;
    padding: 0 12px 8px;

    &.error { color: var(--se-bad); }
    &.warning { color: var(--se-warn); }
    &.info { color: var(--se-mute); }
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

@media (max-width: 767.98px) {
    .se-tr {
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 60px;
    }

    // Too narrow for the badge: the value itself shows the ${VAR} reference
    .se-ref {
        display: none;
    }

    .se-value .se-cell {
        padding-right: 9px;
    }
}
</style>
