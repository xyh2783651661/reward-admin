import { h, ref } from "vue";
import { ElButton, ElNotification } from "element-plus";
import { formatBytes } from "@pureadmin/utils";

/** 快速请求不闪通知。原生下载交接之后的进度、暂停、取消由浏览器负责。 */
export function showDownloadProgress(cancel: () => void) {
  const status = ref("正在准备文件…");
  let notice: ReturnType<typeof ElNotification> | undefined;
  const timer = window.setTimeout(() => {
    notice = ElNotification({
      title: "文件下载",
      position: "bottom-right",
      duration: 0,
      showClose: false,
      message: () =>
        h("div", [
          h("div", status.value),
          h(
            ElButton,
            { link: true, type: "primary", onClick: cancel },
            () => "取消下载"
          )
        ])
    });
  }, 800);

  return {
    update(loaded: number, total?: number, rate?: number) {
      const parts = [formatBytes(loaded)];
      if (total && total >= loaded) {
        parts.push(
          "/ " + formatBytes(total),
          Math.floor((loaded * 100) / total) + "%"
        );
      }
      if (rate && rate > 0) {
        parts.push(formatBytes(rate) + "/s");
        if (total && total > loaded)
          parts.push("约剩 " + Math.ceil((total - loaded) / rate) + " 秒");
      }
      status.value = parts.join(" ");
    },
    close() {
      window.clearTimeout(timer);
      notice?.close();
    }
  };
}
