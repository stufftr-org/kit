/** marmot-ts' database as plain rows, to give a device's groups to another browser, and emptied */

import type { MarmotDatabase } from '@internet-privacy/marmot-ts';

type Group = Awaited<ReturnType<MarmotDatabase['groups']['open']>>;

/** The rows of a table that an adapter can leave out; without them a group isn't whole */
async function rowsOf<T>(table: { all?: () => Promise<T[]> }): Promise<T[]> {
  if (!table.all) throw new Error("This storage can't give its groups to another device");
  return table.all();
}

async function readGroup(id: string, group: Group) {
  const messages = await rowsOf(group.messages);
  const secrets = await group.mediaSecrets.list();
  return {
    id,
    record: await group.group(),
    publication: await group.publication(),
    history: await rowsOf(group.history),
    disbandCandidates: await group.disbandCandidates.all(),
    wrappers: await rowsOf(group.wrappers),
    effects: await rowsOf(group.effects),
    backfill: await rowsOf(group.backfill),
    messages,
    retention: await Promise.all(
      messages.map(async ({ id }) => ({ id, until: await group.messageRetention.get(id) }))
    ),
    deliveries: await rowsOf(group.deliveries),
    mediaSecrets: (
      await Promise.all(secrets.map((s) => group.mediaSecrets.get(s.componentId, s.stateTag)))
    ).filter((secret) => secret !== undefined),
    mediaSecretRefs: await rowsOf(group.mediaSecretRefs),
  };
}
type GroupRows = Awaited<ReturnType<typeof readGroup>>;

/** A device's groups and key packages */
export interface DatabaseRows {
  groups: GroupRows[];
  /** Whether the account is still in each group */
  registered: Awaited<ReturnType<MarmotDatabase['account']['groups']['all']>>;
  keyPackages: Awaited<ReturnType<MarmotDatabase['account']['keyPackages']['all']>>;
}

export async function readDatabase({ account, groups }: MarmotDatabase): Promise<DatabaseRows> {
  const registered = await account.groups.all();
  const read: GroupRows[] = [];
  for (const { id } of registered) {
    const group = await groups.open(id);
    read.push(await readGroup(id, group).finally(() => group.close()));
  }
  return { groups: read, registered, keyPackages: await account.keyPackages.all() };
}

async function putAll<T>(table: { put: (row: T) => Promise<void> }, rows: readonly T[]) {
  for (const row of rows) await table.put(row);
}

async function writeGroup(group: Group, rows: GroupRows): Promise<void> {
  await group.transaction(async (tx) => {
    await tx.updateGroup(rows.record);
    await tx.setPublication(rows.publication ?? null);
    await putAll(tx.history, rows.history);
    await putAll(tx.disbandCandidates, rows.disbandCandidates);
    await putAll(tx.wrappers, rows.wrappers);
    await putAll(tx.effects, rows.effects);
    await putAll(tx.backfill, rows.backfill);
    await putAll(tx.messages, rows.messages);
    for (const { id, until } of rows.retention) {
      if (until !== undefined) await tx.messageRetention.put(id, until);
    }
    await putAll(tx.deliveries, rows.deliveries);
    await putAll(tx.mediaSecrets, rows.mediaSecrets);
    await putAll(tx.mediaSecretRefs, rows.mediaSecretRefs);
  });
}

/** Adds what isn't there yet: this device keeps its own groups and keys */
export async function addToDatabase(
  { account, groups }: MarmotDatabase,
  rows: DatabaseRows
): Promise<void> {
  const here = new Set((await account.groups.all()).map((group) => group.id));
  for (const row of rows.groups) {
    if (here.has(row.id)) continue;
    const group = await groups.open(row.id);
    await writeGroup(group, row).finally(() => group.close());
  }
  const keys = new Set((await account.keyPackages.all()).map((row) => row.ref));
  await account.transaction(async (tx) => {
    for (const row of rows.registered) if (!here.has(row.id)) await tx.groups.put(row);
    for (const row of rows.keyPackages) if (!keys.has(row.ref)) await tx.keyPackages.put(row);
  });
}

export async function clearDatabase({ account, groups }: MarmotDatabase): Promise<void> {
  const registered = (await account.groups.all()).map((group) => group.id);
  const stored = (await groups.list?.()) ?? [];
  for (const id of new Set([...registered, ...stored])) await groups.drop(id);
  await account.transaction(async (tx) => {
    for (const { id } of await tx.groups.all()) await tx.groups.delete(id);
    for (const { ref } of await tx.keyPackages.all()) await tx.keyPackages.delete(ref);
    for (const { id } of await tx.intents.all()) await tx.intents.delete(id);
    for (const state of ['received', 'unread', 'seen'] as const) {
      for (const { id } of await tx.invites.byState(state)) await tx.invites.delete(id);
    }
  });
}
