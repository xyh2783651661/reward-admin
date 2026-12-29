import { h } from "vue";
import { ElMessageBox } from "element-plus";

export async function confirmChanges(
  title: string,
  changes: string[],
  confirmButtonText: string
) {
  const content = h(
    "div",
    {
      style: {
        maxHeight: "48vh",
        overflow: "auto",
        overflowWrap: "anywhere",
        whiteSpace: "pre-wrap"
      }
    },
    changes.map(text => h("p", { style: { padding: "6px 0" } }, text))
  );
  return ElMessageBox.confirm(content, title, {
    confirmButtonText,
    cancelButtonText: "返回修改",
    closeOnClickModal: false,
    type: "warning"
  }).then(
    () => true,
    () => false
  );
}
