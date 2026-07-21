<template>
  <div>
    <label>xml<input type="radio" value="xml" v-model="view" /></label>
    <label>table<input type="radio" value="table" v-model="view" /> </label>
  </div>

  <template v-if="view === 'xml'">
    <h2>XML</h2>
    <pre> {{ xml }} </pre>
  </template>

  <template v-else>
    <h2>Grouped table</h2>
    <div>
      <label>
        group by:
        <select v-model="groupByKey">
          <option value="category">category</option>
          <option value="currency">currency</option>
          <option value="account">account</option>
        </select>
      </label>
    </div>
    <table>
      <thead>
        <tr class="header">
          <td v-for="header in headers" :key="header">
            {{ header }}
          </td>
        </tr>
      </thead>
      <tbody>
        <template v-for="([key, value], idx) in [...groupedData]" :key="idx">
          <tr @click="groupToggle(key)" class="group">
            <td>
              <div style="display: flex; justify-content: space-between">
                <span>{{ key }}</span>
              </div>
            </td>
          </tr>

          <template v-if="!hidden.has(key)">
            <tr v-for="(row, idx) in value" :key="idx">
              <td v-for="header in headers" :key="header">
                {{ row[header] }}
              </td>
            </tr>

            <tr v-if="value.length > 1">
              <td style="text-align: right">
                <span v-if="value.length > 1"> total: {{ totalGet(value) ?? '…' }}PLN </span>
              </td>
            </tr>
          </template>
        </template>
      </tbody>
    </table>
  </template>

  <table>
    <tr v-for="(item, idx) in data" :key="idx">
      <td v-for="(_, key) in item" :key="key">
        <input type="text" v-model="item[key]" @input="scheduleRecompute" />
      </td>
    </tr>
  </table>
</template>

<script setup lang="ts">
  import { computed, reactive, ref, toRaw } from 'vue';
  import { dataGroup, toXml, useExampleData } from './utils';

  const view = ref<'xml' | 'table'>('table');

  type Data = {
    category: string;
    amount: string;
    currency: string;
    account: string;
    [key: string]: string;
  };

  const data = useExampleData<Data>();
  const editTrigger = ref(0);
  const EDIT_DEBOUNCE_MS = 300;
  let editDebounceHandle: ReturnType<typeof setTimeout> | undefined;

  function scheduleRecompute() {
    if (editDebounceHandle !== undefined) clearTimeout(editDebounceHandle);
    editDebounceHandle = setTimeout(() => {
      editTrigger.value++;
    }, EDIT_DEBOUNCE_MS);
  }

  const xml = computed(() => {
    const loaded = data.value;
    editTrigger.value;
    return toXml(loaded ? toRaw(loaded) : []);
  });

  const groupByKey = ref<'category' | 'currency' | 'account'>('category');

  const groupedData = computed(() => {
    const loaded = data.value;
    editTrigger.value;
    return loaded ? dataGroup(toRaw(loaded), groupByKey.value) : new Map<string, Data[]>();
  });
  const headers = computed(() =>
    Object.keys(data.value?.[0] ?? {}).filter((i) => i !== groupByKey.value),
  );

  const hidden = reactive(new Set<string>());
  function groupToggle(groupKey: string) {
    hidden.has(groupKey) ? hidden.delete(groupKey) : hidden.add(groupKey);
  }

  const rateCache = new Map<string, Promise<number>>();
  function getRate(currency: string) {
    const key = currency.toLowerCase();
    let rate = rateCache.get(key);
    if (!rate) {
      rate = plnToCurrency(key);
      rateCache.set(key, rate);
    }
    return rate;
  }

  const totalsCache = new WeakMap<object[], number>();
  const totalsPending = new WeakSet<object[]>();
  const totalsVersion = ref(0);

  function totalGet(items: { amount: string | number; currency: string }[]) {
    totalsVersion.value;

    const cached = totalsCache.get(items);
    if (cached !== undefined) return cached;

    if (!totalsPending.has(items)) {
      totalsPending.add(items);
      computeTotal(items);
    }

    return null;
  }

  async function computeTotal(items: { amount: string | number; currency: string }[]) {
    const currencies = [...new Set(items.map((row) => row.currency.toLowerCase()))];
    const rates = new Map(
      await Promise.all(currencies.map(async (curr) => [curr, await getRate(curr)] as const)),
    );

    const sum = items.reduce((acc, row) => {
      const rate = rates.get(row.currency.toLowerCase()) ?? 1;
      return acc + Number(row.amount) / rate;
    }, 0);

    totalsCache.set(items, Math.round(sum * 100) / 100);
    totalsPending.delete(items);
    totalsVersion.value++;
  }

  async function plnToCurrency(curr: string) {
    if (curr === 'pln') return 1;

    const res = await fetch(`http://localhost:5173/currency/pln-to-${curr.toLowerCase()}`);
    const text = await res.text();
    return Number(text.trim());
  }
</script>

<style scoped>
  pre {
    text-align: left;
  }
</style>
