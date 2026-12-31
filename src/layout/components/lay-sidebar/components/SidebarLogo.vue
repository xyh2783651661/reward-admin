<script setup lang="ts">
import { getTopMenu } from "@/router/utils";
import { useNav } from "@/layout/hooks/useNav";

defineProps({
  collapse: Boolean
});

const { title, getLogo, getDarkLogo } = useNav();
</script>

<template>
  <div class="sidebar-logo-container" :class="{ collapses: collapse }">
    <transition name="sidebarLogoFade">
      <router-link
        v-if="collapse"
        key="collapse"
        :title="title"
        class="sidebar-logo-link"
        :to="getTopMenu()?.path ?? '/'"
      >
        <img
          class="brand-logo brand-logo-light"
          :src="getLogo()"
          alt="Reward"
        />
        <img
          class="brand-logo brand-logo-dark"
          :src="getDarkLogo()"
          alt="Reward"
        />
        <span class="sidebar-title">{{ title }}</span>
      </router-link>
      <router-link
        v-else
        key="expand"
        :title="title"
        class="sidebar-logo-link"
        :to="getTopMenu()?.path ?? '/'"
      >
        <img
          class="brand-logo brand-logo-light"
          :src="getLogo()"
          alt="Reward"
        />
        <img
          class="brand-logo brand-logo-dark"
          :src="getDarkLogo()"
          alt="Reward"
        />
        <span class="sidebar-title">{{ title }}</span>
      </router-link>
    </transition>
  </div>
</template>

<style lang="scss" scoped>
.sidebar-logo-container {
  position: relative;
  width: 100%;
  height: 48px;
  overflow: hidden;

  .sidebar-logo-link {
    display: flex;
    flex-wrap: nowrap;
    align-items: center;
    height: 100%;
    padding-left: 11px;

    .brand-logo {
      display: inline-block;
      flex-shrink: 0;
      width: 32px;
      height: 32px;
      object-fit: contain;
    }

    .brand-logo-dark {
      display: none;
    }

    .sidebar-title {
      display: inline-block;
      height: 32px;
      margin: 2px 0 0 12px;
      overflow: hidden;
      text-overflow: ellipsis;
      font-size: 18px;
      font-weight: 600;
      line-height: 32px;
      color: var(--pure-theme-sub-menu-active-text);
      white-space: nowrap;
    }
  }
}

:global(html.dark) .sidebar-logo-container .brand-logo-light,
:global(html[data-theme]:not([data-theme="light"]))
  .sidebar-logo-container
  .brand-logo-light {
  display: none;
}

:global(html.dark) .sidebar-logo-container .brand-logo-dark,
:global(html[data-theme]:not([data-theme="light"]))
  .sidebar-logo-container
  .brand-logo-dark {
  display: inline-block;
}
</style>
