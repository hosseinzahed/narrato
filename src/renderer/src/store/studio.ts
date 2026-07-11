import { create } from 'zustand'

/** Transient UI state for navigating into the Post Studio. */
interface StudioState {
  /** Post currently open in the Studio, if any. */
  activePostId: string | null
  setActivePostId: (id: string | null) => void
}

export const useStudioStore = create<StudioState>((set) => ({
  activePostId: null,
  setActivePostId: (id) => set({ activePostId: id })
}))
