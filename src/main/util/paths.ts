import { app } from 'electron'
import { join } from 'node:path'

/**
 * Central resolver for all on-disk locations. Everything lives under Electron's
 * managed `userData` directory (the correct cross-platform app-data location),
 * so we never hand-roll home-directory paths.
 */
export const paths = {
  userData(): string {
    return app.getPath('userData')
  },
  database(): string {
    return join(this.userData(), 'narrato.db')
  },
  postsRoot(): string {
    return join(this.userData(), 'posts')
  },
  postFolder(folder: string): string {
    return join(this.postsRoot(), folder)
  },
  assets(): string {
    return join(this.userData(), 'assets')
  },
  contentCache(): string {
    return join(this.userData(), 'content-cache')
  }
}
