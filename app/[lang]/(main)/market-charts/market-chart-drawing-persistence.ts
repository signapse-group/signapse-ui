import type {
  MarketChartDrawingClearRequest,
  MarketChartDrawingContextRequest,
  MarketChartDrawingChangedEventResponse,
  MarketChartDrawingCreatedEventResponse,
  MarketChartDrawingCreateRequest,
  MarketChartDrawingData,
  MarketChartDrawingDeleteRequest,
  MarketChartDrawingMutationResponse,
  MarketChartDrawingResponse,
  MarketChartDrawingRevisionResponse,
  MarketChartDrawingSetResponse,
  MarketChartDrawingUpdateRequest,
} from "@/app/lib/market-charts/definitions"

export type MarketChartDrawingActionResult<T> =
  { success: true; data: T } | { success: false; error: string; code?: string }

export interface MarketChartDrawingPersistenceActions {
  load: (
    context: MarketChartDrawingContextRequest
  ) => Promise<MarketChartDrawingActionResult<MarketChartDrawingSetResponse>>
  create: (
    request: MarketChartDrawingCreateRequest
  ) => Promise<
    MarketChartDrawingActionResult<MarketChartDrawingMutationResponse>
  >
  update: (
    request: MarketChartDrawingUpdateRequest
  ) => Promise<
    MarketChartDrawingActionResult<MarketChartDrawingMutationResponse>
  >
  delete: (
    request: MarketChartDrawingDeleteRequest
  ) => Promise<
    MarketChartDrawingActionResult<MarketChartDrawingRevisionResponse>
  >
  clear: (
    request: MarketChartDrawingClearRequest
  ) => Promise<
    MarketChartDrawingActionResult<MarketChartDrawingRevisionResponse>
  >
}

export interface MarketChartDrawingPersistenceMetadata {
  drawingId: string
  version: number
}

export interface MarketChartDrawingConflict {
  overlayId: string
  drawingId: string
  localData: MarketChartDrawingData | null
  latestDrawing: MarketChartDrawingResponse | null
  latestLoaded: boolean
  loadError: string | null
  isDeletion: boolean
}

export interface MarketChartDrawingPersistenceSnapshot {
  contextKey: string
  loadState: "idle" | "loading" | "ready" | "error"
  loadError: string | null
  revision: number | null
  drawings: MarketChartDrawingResponse[]
  hydrationVersion: number
  hasUnsavedChanges: boolean
  isSaving: boolean
  hasSavedChanges: boolean
  saveError: string | null
  conflict: MarketChartDrawingConflict | null
  clearError: string | null
  clearNeedsReload: boolean
  clearNeedsReconfirmation: boolean
}

interface DrawingQueueEntry {
  overlayId: string
  data: MarketChartDrawingData
  persisted: MarketChartDrawingPersistenceMetadata | null
  savedData: MarketChartDrawingData | null
  deleted: boolean
  inFlight: boolean
  state: "saved" | "saving" | "error" | "conflict"
  error: string | null
  pending: PendingDrawingOperation | null
  conflict: MarketChartDrawingConflict | null
  conflictGeneration: number
}

type PendingDrawingOperation =
  | { kind: "create"; requestId: string; data: MarketChartDrawingData }
  | {
      kind: "update"
      drawingId: string
      expectedVersion: number
      requestId: string
      data: MarketChartDrawingData
    }
  | {
      kind: "delete"
      drawingId: string
      expectedVersion: number
      requestId: string
    }

interface PendingClearOperation {
  expectedRevision: number
  requestId: string
}

interface QueueCallbacks {
  onMetadataChange: (
    overlayId: string,
    metadata: MarketChartDrawingPersistenceMetadata
  ) => void
  onReplaceDrawing: (
    overlayId: string,
    drawing: MarketChartDrawingResponse | null
  ) => void
}

export interface MarketChartDrawingClearResult {
  status: "saved" | "conflict" | "error"
  error?: string
  revision?: number
}

export function createMarketChartDrawingContextKey({
  workspaceId,
  assetId,
  timeframe,
}: MarketChartDrawingContextRequest) {
  return `${workspaceId}:${assetId}:${timeframe}`
}

export class MarketChartDrawingPersistenceQueue {
  private readonly listeners = new Set<() => void>()
  private readonly entries = new Map<string, DrawingQueueEntry>()
  private readonly records = new Map<string, MarketChartDrawingResponse>()
  private conversationReloadVersions = new Map<string, number>()
  private snapshot: MarketChartDrawingPersistenceSnapshot = {
    contextKey: "",
    loadState: "idle",
    loadError: null,
    revision: null,
    drawings: [],
    hydrationVersion: 0,
    hasUnsavedChanges: false,
    isSaving: false,
    hasSavedChanges: false,
    saveError: null,
    conflict: null,
    clearError: null,
    clearNeedsReload: false,
    clearNeedsReconfirmation: false,
  }
  private pendingClear: PendingClearOperation | null = null
  private observedRevision = 0
  private reconciledRevision = 0
  private loadGeneration = 0
  private disposed = false
  private callbacks: QueueCallbacks

  constructor(
    private readonly context: MarketChartDrawingContextRequest,
    private readonly actions: MarketChartDrawingPersistenceActions,
    callbacks?: QueueCallbacks,
    private readonly createRequestId = () => globalThis.crypto.randomUUID()
  ) {
    this.callbacks = callbacks ?? {
      onMetadataChange: () => {},
      onReplaceDrawing: () => {},
    }
    this.snapshot = {
      ...this.snapshot,
      contextKey: createMarketChartDrawingContextKey(context),
    }
  }

  setCallbacks(callbacks: QueueCallbacks) {
    this.callbacks = callbacks
  }

  getSnapshot = () => this.snapshot

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  activate() {
    this.disposed = false
  }

  dispose() {
    this.disposed = true
    this.loadGeneration += 1
    this.listeners.clear()
  }

  async load({
    hydrate = true,
    silent = false,
    minimumRevision,
  }: {
    hydrate?: boolean
    silent?: boolean
    minimumRevision?: number
  } = {}): Promise<
    MarketChartDrawingActionResult<MarketChartDrawingSetResponse>
  > {
    const generation = ++this.loadGeneration
    if (!silent || this.snapshot.revision === null) {
      this.update({ loadState: "loading", loadError: null })
    }
    let result: MarketChartDrawingActionResult<MarketChartDrawingSetResponse>
    try {
      result = await this.actions.load(this.context)
    } catch {
      result = { success: false, error: "" }
    }

    if (this.disposed || generation !== this.loadGeneration) {
      return result
    }

    if (!result.success) {
      this.update({ loadState: "error", loadError: result.error })
      return result
    }

    const requiredRevision = Math.max(
      this.snapshot.revision ?? 0,
      this.observedRevision,
      minimumRevision ?? 0
    )
    if (result.data.revision < requiredRevision) {
      return this.load({
        hydrate,
        silent: true,
        minimumRevision: requiredRevision,
      })
    }

    this.observedRevision = Math.max(
      this.observedRevision,
      result.data.revision
    )
    this.applyDrawingSet(
      result.data,
      hydrate || this.snapshot.hydrationVersion === 0
    )
    return result
  }

  acceptCreatedDrawing(event: MarketChartDrawingCreatedEventResponse) {
    if (
      this.disposed ||
      event.workspaceId !== this.context.workspaceId ||
      event.assetId !== this.context.assetId ||
      event.timeframe !== this.context.timeframe
    ) {
      return false
    }

    const pendingCreate = this.findPendingCreate(event.drawing)
    if (pendingCreate) {
      this.setPendingCreateMetadata(pendingCreate, event.drawing)
    }

    const existing = this.records.get(event.drawing.id)
    if (existing && existing.version >= event.drawing.version) {
      if (event.revision <= (this.snapshot.revision ?? 0)) return false

      this.snapshot = { ...this.snapshot, revision: event.revision }
      this.publish()
      return true
    }

    if (
      !existing &&
      this.snapshot.revision !== null &&
      event.revision <= this.snapshot.revision
    ) {
      void this.load({ hydrate: false, silent: true })
      return false
    }

    this.records.set(event.drawing.id, event.drawing)
    this.snapshot = {
      ...this.snapshot,
      revision: Math.max(this.snapshot.revision ?? 0, event.revision),
    }
    this.publish()
    return true
  }

  async refreshFromConversationResult(
    drawings: readonly MarketChartDrawingResponse[]
  ) {
    if (this.disposed) return

    const versions = new Map(this.conversationReloadVersions)
    let needsReload = false
    for (const drawing of drawings) {
      const knownVersion = Math.max(
        this.records.get(drawing.id)?.version ?? 0,
        versions.get(drawing.id) ?? 0
      )
      if (drawing.version <= knownVersion) continue
      versions.set(drawing.id, drawing.version)
      needsReload = true
    }
    if (!needsReload) return

    // Conversation results can be replayed after the saved drawing was deleted.
    this.conversationReloadVersions = versions
    try {
      await this.load({ hydrate: false, silent: true })
    } finally {
      if (this.conversationReloadVersions === versions) versions.clear()
    }
  }

  acceptChangedDrawing(event: MarketChartDrawingChangedEventResponse) {
    if (
      this.disposed ||
      event.workspaceId !== this.context.workspaceId ||
      event.assetId !== this.context.assetId ||
      event.timeframe !== this.context.timeframe
    ) {
      return false
    }

    if (
      event.revision <= this.reconciledRevision ||
      event.revision <= this.observedRevision
    ) {
      return false
    }

    this.observedRevision = event.revision
    void this.load({
      hydrate: false,
      silent: true,
      minimumRevision: event.revision,
    })
    return true
  }

  save(
    overlayId: string,
    data: MarketChartDrawingData,
    metadata: MarketChartDrawingPersistenceMetadata | null
  ) {
    if (this.disposed) return

    let entry = this.entries.get(overlayId)

    if (!entry) {
      const savedRecord = metadata
        ? (this.records.get(metadata.drawingId) ?? null)
        : null
      entry = {
        overlayId,
        data,
        persisted:
          metadata ??
          (savedRecord
            ? { drawingId: savedRecord.id, version: savedRecord.version }
            : null),
        savedData: savedRecord?.data ?? null,
        deleted: false,
        inFlight: false,
        state: "saved",
        error: null,
        pending: null,
        conflict: null,
        conflictGeneration: 0,
      }
      this.entries.set(overlayId, entry)
    }

    entry.data = data
    entry.deleted = false

    if (metadata) {
      entry.persisted = metadata
    }

    if (entry.conflict) {
      entry.conflict = { ...entry.conflict, localData: data }
      this.update({ conflict: entry.conflict })
      return
    }

    if (
      !entry.inFlight &&
      !entry.pending &&
      entry.savedData &&
      drawingsEqual(entry.savedData, data)
    ) {
      entry.state = "saved"
      this.publish()
      return
    }

    if (entry.state === "error") {
      this.publish()
      return
    }

    if (entry.inFlight) {
      this.publish()
      return
    }

    void this.flush(entry)
  }

  remove(
    overlayId: string,
    data: MarketChartDrawingData,
    metadata: MarketChartDrawingPersistenceMetadata | null
  ) {
    if (this.disposed) return

    let entry = this.entries.get(overlayId)

    if (!entry) {
      const savedRecord = metadata
        ? (this.records.get(metadata.drawingId) ?? null)
        : null
      if (!metadata && !savedRecord) return

      entry = {
        overlayId,
        data,
        persisted:
          metadata ??
          (savedRecord
            ? { drawingId: savedRecord.id, version: savedRecord.version }
            : null),
        savedData: savedRecord?.data ?? data,
        deleted: true,
        inFlight: false,
        state: "saved",
        error: null,
        pending: null,
        conflict: null,
        conflictGeneration: 0,
      }
      this.entries.set(overlayId, entry)
    }

    entry.data = data
    entry.deleted = true
    if (metadata) entry.persisted = metadata

    if (entry.conflict) {
      entry.conflict = { ...entry.conflict, localData: null, isDeletion: true }
      this.update({ conflict: entry.conflict })
      return
    }

    if (!entry.inFlight && !entry.pending && !entry.persisted) {
      this.entries.delete(overlayId)
      this.publish()
      return
    }

    if (entry.state === "error") {
      this.publish()
      return
    }

    if (entry.inFlight) {
      this.publish()
      return
    }

    void this.flush(entry)
  }

  async retry() {
    await Promise.all(
      [...this.entries.values()]
        .filter((entry) => entry.state === "error" && !entry.inFlight)
        .map((entry) => this.flush(entry))
    )
  }

  async resolveConflict(
    overlayId: string,
    choice: "keep-local" | "use-latest"
  ) {
    const entry = this.entries.get(overlayId)
    const conflict = entry?.conflict

    if (!entry || !conflict?.latestLoaded || this.disposed) return

    const latest = conflict.latestDrawing
    entry.conflict = null
    this.update({ conflict: null })

    if (choice === "use-latest") {
      if (latest) {
        entry.data = latest.data
        entry.savedData = latest.data
        entry.persisted = { drawingId: latest.id, version: latest.version }
        entry.deleted = false
        entry.state = "saved"
        this.records.set(latest.id, latest)
        this.callbacks.onReplaceDrawing(overlayId, latest)
      } else {
        this.entries.delete(overlayId)
        this.callbacks.onReplaceDrawing(overlayId, null)
      }
      this.publish()
      return
    }

    if (entry.deleted && !latest) {
      this.entries.delete(overlayId)
      this.callbacks.onReplaceDrawing(overlayId, null)
      this.publish()
      return
    }

    if (latest) {
      entry.persisted = { drawingId: latest.id, version: latest.version }
      entry.savedData = latest.data
      this.records.set(latest.id, latest)
    } else {
      entry.persisted = null
      entry.savedData = null
    }

    entry.pending = null
    entry.state = "saved"
    void this.flush(entry)
  }

  async retryConflictLoad(overlayId: string): Promise<void> {
    const entry = this.entries.get(overlayId)
    const conflict = entry?.conflict
    if (!entry || !conflict || this.disposed) return

    const generation = ++entry.conflictGeneration
    conflict.latestLoaded = false
    conflict.loadError = null
    this.update({ conflict: { ...conflict } })
    let result: MarketChartDrawingActionResult<MarketChartDrawingSetResponse>
    try {
      result = await this.actions.load(this.context)
    } catch {
      result = { success: false, error: "" }
    }

    if (
      this.disposed ||
      generation !== entry.conflictGeneration ||
      entry.conflict !== conflict
    ) {
      return
    }

    if (!result.success) {
      conflict.loadError = result.error
    } else {
      if (
        this.snapshot.revision !== null &&
        result.data.revision < this.snapshot.revision
      ) {
        return this.retryConflictLoad(overlayId)
      }

      const latest = result.data.drawings.find(
        (drawing) => drawing.id === conflict.drawingId
      )
      conflict.latestDrawing = latest ?? null
      conflict.latestLoaded = true
      this.reconcileDrawingSet(result.data)
      this.update({
        revision: result.data.revision,
      })
    }

    this.update({ conflict: { ...conflict } })
  }

  async clearAll(
    expectedRevision = this.snapshot.revision
  ): Promise<MarketChartDrawingClearResult> {
    if (
      this.disposed ||
      this.snapshot.revision === null ||
      expectedRevision === null
    ) {
      return { status: "error", error: this.snapshot.loadError ?? "" }
    }
    if (this.snapshot.clearNeedsReload) {
      return { status: "error", error: this.snapshot.clearError ?? "" }
    }
    if (this.snapshot.hasUnsavedChanges) {
      return { status: "error", error: this.snapshot.saveError ?? "" }
    }

    this.pendingClear ??= {
      expectedRevision,
      requestId: this.createRequestId(),
    }
    const result = await this.actions.clear({
      ...this.context,
      ...this.pendingClear,
    })

    if (this.disposed) return { status: "error" }

    if (result.success) {
      this.pendingClear = null
      this.snapshot = { ...this.snapshot, hasSavedChanges: true }
      const latestRevision = Math.max(
        this.snapshot.revision ?? 0,
        this.observedRevision
      )
      if (latestRevision > result.data.revision) {
        this.update({
          clearError: null,
          clearNeedsReload: false,
          clearNeedsReconfirmation: false,
        })
        if (this.reconciledRevision < latestRevision) {
          await this.load({
            hydrate: false,
            silent: true,
            minimumRevision: latestRevision,
          })
        }
        return { status: "saved" }
      }

      this.records.clear()
      this.entries.clear()
      this.observedRevision = Math.max(
        this.observedRevision,
        result.data.revision
      )
      this.reconciledRevision = result.data.revision
      this.update({
        revision: Math.max(this.snapshot.revision ?? 0, result.data.revision),
        clearError: null,
        clearNeedsReload: false,
        clearNeedsReconfirmation: false,
      })
      return { status: "saved" }
    }

    if (result.code === "DRAWING_SET_CONFLICT") {
      this.pendingClear = null
      this.update({ clearNeedsReconfirmation: true, clearError: null })
      const loaded = await this.load({ hydrate: true })

      if (!loaded.success) {
        this.update({ clearNeedsReload: true, clearError: loaded.error })
        return { status: "error", error: loaded.error }
      }

      this.update({ clearNeedsReload: false, clearNeedsReconfirmation: true })
      return {
        status: "conflict",
        revision: this.snapshot.revision ?? undefined,
      }
    }

    this.update({ clearError: result.error })
    return { status: "error", error: result.error }
  }

  async retryClearReload() {
    const result = await this.load({ hydrate: true })
    if (result.success) {
      this.update({ clearNeedsReload: false, clearError: null })
    } else {
      this.update({ clearNeedsReload: true, clearError: result.error })
    }
    return result
  }

  private async flush(entry: DrawingQueueEntry) {
    if (this.disposed || entry.inFlight || entry.state === "conflict") return

    const operation = entry.pending ?? this.createOperation(entry)
    if (!operation) {
      this.entries.delete(entry.overlayId)
      this.publish()
      return
    }

    entry.pending = operation
    entry.inFlight = true
    entry.state = "saving"
    entry.error = null
    this.publish()

    let result:
      | MarketChartDrawingActionResult<MarketChartDrawingMutationResponse>
      | MarketChartDrawingActionResult<MarketChartDrawingRevisionResponse>
    try {
      result = await this.runOperation(operation)
    } catch {
      result = { success: false, error: "" }
    }

    if (this.disposed) return

    entry.inFlight = false

    if (!result.success) {
      if (
        result.code === "DRAWING_VERSION_CONFLICT" &&
        operation.kind !== "create"
      ) {
        entry.state = "conflict"
        entry.pending = null
        const conflict: MarketChartDrawingConflict = {
          overlayId: entry.overlayId,
          drawingId: operation.drawingId,
          localData: entry.deleted ? null : entry.data,
          latestDrawing: null,
          latestLoaded: false,
          loadError: null,
          isDeletion: entry.deleted,
        }
        entry.conflict = conflict
        this.update({ conflict })
        await this.retryConflictLoad(entry.overlayId)
      } else {
        entry.state = "error"
        entry.error = result.error
        this.publish()
      }
      return
    }

    this.snapshot = {
      ...this.snapshot,
      revision: Math.max(this.snapshot.revision ?? 0, result.data.revision),
      hasSavedChanges: true,
      clearError: null,
    }

    if (result.data.revision < this.reconciledRevision) {
      const mutation = result.data as MarketChartDrawingMutationResponse
      const drawingId =
        operation.kind === "create" ? mutation.drawingId : operation.drawingId
      const latest = this.records.get(drawingId) ?? null
      const preserveConflict = () => {
        const metadata = latest
          ? { drawingId: latest.id, version: latest.version }
          : operation.kind !== "delete"
            ? { drawingId, version: mutation.version }
            : null
        if (metadata) {
          entry.persisted = metadata
          this.callbacks.onMetadataChange(entry.overlayId, metadata)
        }

        entry.pending = null
        entry.state = "conflict"
        const conflict: MarketChartDrawingConflict = {
          overlayId: entry.overlayId,
          drawingId,
          localData: entry.deleted ? null : entry.data,
          latestDrawing: latest,
          latestLoaded: true,
          loadError: null,
          isDeletion: entry.deleted,
        }
        entry.conflict = conflict
        this.update({ conflict })
      }

      if (operation.kind === "delete") {
        if (latest) {
          preserveConflict()
        } else if (entry.deleted) {
          this.entries.delete(entry.overlayId)
          this.publish()
        } else {
          entry.persisted = null
          entry.savedData = null
          entry.pending = null
          entry.state = "saved"
          void this.flush(entry)
        }
        return
      }

      if (
        !latest ||
        latest.version < mutation.version ||
        !drawingsEqual(latest.data, operation.data)
      ) {
        preserveConflict()
        return
      }

      entry.persisted = { drawingId: latest.id, version: latest.version }
      this.callbacks.onMetadataChange(entry.overlayId, entry.persisted)
      entry.savedData = latest.data
      entry.pending = null

      if (entry.deleted || !drawingsEqual(entry.data, entry.savedData)) {
        entry.state = "saved"
        void this.flush(entry)
        return
      }

      entry.state = "saved"
      this.publish(operation.kind === "create")
      return
    }

    if (operation.kind === "create" || operation.kind === "update") {
      const mutation = result.data as MarketChartDrawingMutationResponse
      const drawingId =
        operation.kind === "create" ? mutation.drawingId : operation.drawingId
      const metadata = {
        drawingId,
        version: mutation.version,
      }
      entry.persisted = metadata
      this.callbacks.onMetadataChange(entry.overlayId, metadata)
      const record: MarketChartDrawingResponse = {
        id: metadata.drawingId,
        version: metadata.version,
        data: operation.data,
        createRequestId:
          operation.kind === "create"
            ? operation.requestId
            : (this.records.get(drawingId)?.createRequestId ?? null),
      }
      this.records.set(record.id, record)
      entry.savedData = operation.data
      entry.error = null
    } else {
      this.records.delete(operation.drawingId)
      this.entries.delete(entry.overlayId)
      this.publish()
      return
    }

    entry.pending = null

    if (entry.deleted || !drawingsEqual(entry.data, entry.savedData)) {
      entry.state = "saved"
      void this.flush(entry)
      return
    }

    entry.state = "saved"
    this.publish(operation.kind === "create")
  }

  private createOperation(
    entry: DrawingQueueEntry
  ): PendingDrawingOperation | null {
    if (entry.deleted) {
      if (!entry.persisted) return null
      return {
        kind: "delete",
        drawingId: entry.persisted.drawingId,
        expectedVersion: entry.persisted.version,
        requestId: this.createRequestId(),
      }
    }

    if (entry.persisted) {
      if (entry.savedData && drawingsEqual(entry.savedData, entry.data)) {
        return null
      }
      return {
        kind: "update",
        drawingId: entry.persisted.drawingId,
        expectedVersion: entry.persisted.version,
        requestId: this.createRequestId(),
        data: entry.data,
      }
    }

    return {
      kind: "create",
      requestId: this.createRequestId(),
      data: entry.data,
    }
  }

  private runOperation(operation: PendingDrawingOperation) {
    if (operation.kind === "create") {
      return this.actions.create({
        ...this.context,
        requestId: operation.requestId,
        data: operation.data,
      })
    }
    if (operation.kind === "update") {
      return this.actions.update({
        ...this.context,
        drawingId: operation.drawingId,
        expectedVersion: operation.expectedVersion,
        requestId: operation.requestId,
        data: operation.data,
      })
    }
    return this.actions.delete({
      ...this.context,
      drawingId: operation.drawingId,
      expectedVersion: operation.expectedVersion,
      requestId: operation.requestId,
    })
  }

  private applyDrawingSet(
    drawingSet: MarketChartDrawingSetResponse,
    hydrate: boolean
  ) {
    this.reconcileDrawingSet(drawingSet)
    this.update(
      {
        loadState: "ready",
        loadError: null,
        revision: drawingSet.revision,
      },
      hydrate
    )
  }

  private reconcileDrawingSet(drawingSet: MarketChartDrawingSetResponse) {
    this.reconciledRevision = Math.max(
      this.reconciledRevision,
      drawingSet.revision
    )
    this.records.clear()
    const drawingsByCreateRequestId = new Map<
      string,
      MarketChartDrawingResponse
    >()
    drawingSet.drawings.forEach((drawing) => {
      this.records.set(drawing.id, drawing)
      if (drawing.createRequestId) {
        drawingsByCreateRequestId.set(drawing.createRequestId, drawing)
      }
    })

    for (const [overlayId, entry] of this.entries) {
      if (entry.pending?.kind === "create") {
        const created = drawingsByCreateRequestId.get(entry.pending.requestId)
        if (created) this.setPendingCreateMetadata(entry, created)
      }

      if (!entry.persisted) continue

      const latest = this.records.get(entry.persisted.drawingId)
      if (entry.state === "saved" && !entry.deleted) {
        if (!latest) {
          this.entries.delete(overlayId)
          continue
        }

        entry.data = latest.data
        entry.savedData = latest.data
        entry.persisted = { drawingId: latest.id, version: latest.version }
      } else if (entry.conflict) {
        entry.conflict.latestDrawing = latest ?? null
        entry.conflict.latestLoaded = true
        entry.conflict.loadError = null
      }
    }
  }

  private findPendingCreate(drawing: MarketChartDrawingResponse) {
    if (!drawing.createRequestId) return null

    return (
      [...this.entries.values()].find(
        (entry) =>
          entry.pending?.kind === "create" &&
          entry.pending.requestId === drawing.createRequestId &&
          (!entry.persisted || entry.persisted.drawingId === drawing.id)
      ) ?? null
    )
  }

  private setPendingCreateMetadata(
    entry: DrawingQueueEntry,
    drawing: MarketChartDrawingResponse
  ) {
    if (entry.persisted && entry.persisted.drawingId !== drawing.id) {
      return
    }

    const metadata = { drawingId: drawing.id, version: drawing.version }
    if (
      entry.persisted?.drawingId === metadata.drawingId &&
      entry.persisted.version === metadata.version
    ) {
      return
    }

    entry.persisted = metadata
    this.callbacks.onMetadataChange(entry.overlayId, metadata)
  }

  private update(
    patch: Partial<MarketChartDrawingPersistenceSnapshot>,
    forceDrawingSync = false
  ) {
    this.snapshot = { ...this.snapshot, ...patch }
    this.publish(forceDrawingSync)
  }

  private publish(forceDrawingSync = false) {
    if (this.disposed) return

    const entries = [...this.entries.values()]
    const conflicts = entries.find((entry) => entry.conflict)?.conflict ?? null
    const saveError =
      entries.find((entry) => entry.state === "error")?.error ?? null
    const drawings = this.getVisibleDrawings()
    const drawingsChanged = !drawingSetsEqual(this.snapshot.drawings, drawings)

    this.snapshot = {
      ...this.snapshot,
      ...(drawingsChanged || forceDrawingSync
        ? {
            drawings,
            hydrationVersion: this.snapshot.hydrationVersion + 1,
          }
        : {}),
      hasUnsavedChanges: entries.some((entry) => entry.state !== "saved"),
      isSaving: entries.some((entry) => entry.inFlight),
      saveError,
      conflict: conflicts,
    }
    this.listeners.forEach((listener) => listener())
  }

  private getVisibleDrawings() {
    const drawings = new Map(this.records)

    for (const entry of this.entries.values()) {
      if (!entry.persisted) continue

      if (entry.deleted) {
        drawings.delete(entry.persisted.drawingId)
      } else if (entry.state !== "saved") {
        drawings.set(entry.persisted.drawingId, {
          id: entry.persisted.drawingId,
          version: entry.persisted.version,
          data: entry.data,
          createRequestId:
            this.records.get(entry.persisted.drawingId)?.createRequestId ??
            null,
        })
      }
    }

    return [...drawings.values()]
  }
}

function drawingSetsEqual(
  left: MarketChartDrawingResponse[],
  right: MarketChartDrawingResponse[]
) {
  return (
    left.length === right.length &&
    left.every((drawing, index) => {
      const candidate = right[index]
      return (
        drawing.id === candidate?.id &&
        drawing.version === candidate.version &&
        drawingsEqual(drawing.data, candidate.data)
      )
    })
  )
}

function drawingsEqual(
  left: MarketChartDrawingData,
  right: MarketChartDrawingData
) {
  return (
    left.tool === right.tool &&
    left.style.color === right.style.color &&
    left.style.size === right.style.size &&
    left.points.length === right.points.length &&
    left.points.every(
      (point, index) =>
        point.timestamp === right.points[index]?.timestamp &&
        point.price === right.points[index]?.price
    )
  )
}
