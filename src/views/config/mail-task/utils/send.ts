import { h } from "vue";
import { ElMessageBox } from "element-plus";
import { checkMailSendTask, sendMailSendTask } from "@/api/mail";
import { resultData } from "@/utils/error";
import { message } from "@/utils/message";

export async function confirmAndSend(id: string | number) {
  const check = resultData(await checkMailSendTask(id));
  if (!check?.snapshot || !(check.valid > 0)) {
    message("没有有效收件人，无法发送", {
      type: "warning"
    });
    return false;
  }
  const approved = await ElMessageBox.confirm(
    h("div", [
      h("div", check.subject),
      h("div", `共 ${check.total} 人，将发送 ${check.valid} 封`),
      h(
        "div",
        `跳过缺邮箱 ${check.missingEmail} 人、格式无效 ${check.invalidEmail} 人、重复邮箱 ${check.duplicateEmail} 人`
      ),
      h("div", "发送后将进入异步发送队列。")
    ]),
    "确认发送？",
    {
      confirmButtonText: "确认发送",
      cancelButtonText: "取消",
      type: "warning",
      closeOnClickModal: false
    }
  ).then(
    () => true,
    () => false
  );
  if (!approved) return false;
  if (resultData(await sendMailSendTask(id, check.snapshot)) !== true)
    throw new Error("任务未提交，请刷新核对");
  message("任务已提交发送", { type: "success" });
  return true;
}
