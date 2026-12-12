/** 构建时注入的最后一次提交时间（vite.config.ts 的 define） */
declare const __COMMIT_TIME__: string

/** 格式化为 202612122102：本地时区的年月日时分 */
export function buildStamp(): string {
  const date = new Date(__COMMIT_TIME__)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}${pad(date.getHours())}${pad(date.getMinutes())}`
}
