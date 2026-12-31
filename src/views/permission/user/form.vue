<script setup lang="ts">
import { hasPerms } from "@/utils/auth";
import {
  passwordHint,
  passwordRule,
  generatePassword
} from "@/utils/managedPassword";
import { ReSelect, type SelectOption } from "@/components/ReSelect";
import { computed, ref } from "vue";
import { roleLabel } from "./utils/roles";
import { formRules } from "./utils/rule";
import type { FormProps } from "./utils/types";

const props = withDefaults(defineProps<FormProps>(), {
  formInline: () => ({
    username: "",
    password: "",
    nickname: "",
    avatar: "",
    phone: "",
    email: "",
    status: 1,
    remark: "",
    roleIds: []
  }),
  roleOptions: () => []
});

const ruleFormRef = ref();
const newFormInline = ref(props.formInline);
const roleOptions = computed<SelectOption[]>(() => {
  const active = props.roleOptions.filter(role => role.status !== 0);
  const inactive = (newFormInline.value.roleIds ?? []).filter(
    id => !roleLabel(id, active).active
  );
  return [
    ...active.map(role => ({ value: role.id, label: role.roleName })),
    ...inactive.map(id => ({ value: id, label: roleLabel(id, active).label }))
  ];
});

function getRef() {
  return ruleFormRef.value;
}

defineExpose({ getRef });
</script>

<template>
  <el-form
    ref="ruleFormRef"
    :model="newFormInline"
    :rules="formRules"
    label-width="82px"
  >
    <el-form-item label="用户名" prop="username">
      <el-input
        v-model="newFormInline.username"
        :disabled="!!newFormInline.id"
        placeholder="请输入用户名"
      />
    </el-form-item>
    <el-form-item
      v-if="!newFormInline.id"
      label="初始密码"
      prop="password"
      :rules="[passwordRule]"
    >
      <el-input
        v-model="newFormInline.password"
        type="password"
        show-password
        autocomplete="new-password"
        :placeholder="passwordHint"
      >
        <template #append
          ><el-button @click="newFormInline.password = generatePassword()"
            >生成密码</el-button
          ></template
        >
      </el-input>
      <small>请在保存前妥善记录并通过安全渠道交付。保存后无法查看原文。</small>
    </el-form-item>

    <el-form-item label="昵称">
      <el-input v-model="newFormInline.nickname" placeholder="请输入昵称" />
    </el-form-item>
    <el-form-item label="手机号">
      <el-input v-model="newFormInline.phone" placeholder="请输入手机号" />
    </el-form-item>
    <el-form-item label="邮箱">
      <el-input v-model="newFormInline.email" placeholder="请输入邮箱" />
    </el-form-item>
    <el-form-item v-if="hasPerms('permission:user:assign-roles')" label="角色">
      <ReSelect
        v-model="newFormInline.roleIds"
        multiple
        class="w-full"
        placeholder="请选择角色"
        :options="roleOptions"
      />
    </el-form-item>
    <el-form-item label="状态">
      <el-switch
        v-model="newFormInline.status"
        :active-value="1"
        :inactive-value="0"
      />
    </el-form-item>
    <el-form-item label="备注">
      <el-input
        v-model="newFormInline.remark"
        type="textarea"
        placeholder="请输入备注"
      />
    </el-form-item>
  </el-form>
</template>
