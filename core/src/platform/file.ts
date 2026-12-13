/**
 * 文件能力契约（另存文件 / 打开文件）。
 *
 * 收窄为「文本文件」：
 * - 二进制要跨端处理编码、内存与写入方式，差异过大，等有实际需求再另加
 *   `saveBinaryFile` / `openBinaryFile`，不改动本契约的方法。
 *
 * 取消语义统一为「正常返回」而不是抛错，业务侧不必 try/catch 区分取消与失败：
 * - `saveTextFile` 用户取消（含浏览器/宿主不给位置）→ `false`
 * - `openTextFile` 用户取消 → `null`
 * 平台不支持或写入失败 → 抛错，由业务侧提示。
 *
 * 注意：Web 的「另存为」由浏览器接管下载位置，`true` 只代表已触发下载，
 * 不代表文件已落盘——这是平台差异，业务侧不要依赖返回值做「已保存」断言。
 */
export interface SaveTextFileOptions {
  /** 建议文件名（含扩展名）；浏览器与宿主可能改写，不保证落盘名一致 */
  name: string;
  /** 文本内容 */
  content: string;
  /** MIME，仅 Web 用于 Blob 类型标注；其它端忽略 */
  mime?: string;
}

export interface OpenedTextFile {
  /** 用户所选文件的文件名（不含路径） */
  name: string;
  /** 文件全文 */
  content: string;
}

export interface OpenTextFileOptions {
  /** 文件类型过滤，Web 对应 input[accept]，宿主对应对话框过滤器；不传则不过滤 */
  accept?: string;
}

export interface FileCapability {
  readonly id: 'file';
  /** 另存文件；用户取消返回 false */
  saveTextFile(options: SaveTextFileOptions): Promise<boolean>;
  /** 打开文件；用户取消返回 null */
  openTextFile(options?: OpenTextFileOptions): Promise<OpenedTextFile | null>;
}
