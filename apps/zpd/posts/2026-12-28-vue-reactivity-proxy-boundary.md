---
date: 2026-12-28
issue: 1
topic_key: vue-reactivity-proxy-boundary
title: 代理的边界：你摸到的每一层，都被包了一层
domain: 前端 / 响应式系统
level: 3
zpd_note: 若你已会用 shallowRef / markRaw 让地图实例脱离深度响应式，本期把 how 推到 why，补上机制与现场判据。
---

# ZPD 认知拓展 · 第 01 期

**主题**：代理的边界 —— Vue 响应式与第三方地图引擎  
**难度档**：L3（机制解释 + 语义陷阱）  
**为何是它**：不少团队都经历过类似场景——把 OpenLayers / Cesium 等**重型引擎实例**放进 `reactive` 后，页面卡顿甚至主线程长时间无响应。修复往往停在「改成 shallowRef / markRaw」。**会的动作 ≠ 懂的原理**：今天把 how 推到 why，再推到「下次不看事故也能判断」的判据。

---

## 一、你已经可能遇到过的现象

典型症状：`Performance` 面板里 `flushJobs` 持续占满微任务队列，CPU 与主线程阻塞；把地图及图层相关状态**脱离深度响应式**（例如 `shallowRef` + 只替换 `.value`，或对实例 `markRaw`）后，交互恢复正常。

这个结论只回答了一个问题：**改哪里**。它没回答三个更要紧的问题：为什么 Proxy 会慢到卡死主线程？为什么「脱离响应式」能治本而不是绕路？下次遇到 Cesium Viewer、WebSocket 连接对象、图表实例，凭什么当场判断该不该放进响应式？

## 二、机制：Proxy + 惰性深度 = 摸到哪一层，包到哪一层

**1. Vue 3 的响应式 = Proxy。** 官方文档写得很直白：JavaScript 里劫持属性访问只有两条路——getter/setter 和 Proxy；Vue 2 用 getter/setter 是受旧浏览器兼容性所迫，Vue 3 改用 Proxy 创建响应式对象。

**2. Proxy 是语言层的对象包装**：它拦的是对象的「内部方法」——读属性（get）、写属性（set）、判断属性存在（has）、删属性（deleteProperty）、枚举键（ownKeys）等（MDN）。也就是说：**穿过代理的每一次属性访问，都要走一遍拦截函数**。

**3. 关键是「深度」的时机。** Vue 的深度转换不是构造时把整棵树递归包完，而是**访问时按需包**。源码 `baseHandlers.ts` 的 get 陷阱顺序是：

```js
const res = Reflect.get(target, key, receiver)
if (!isReadonly) {
  track(target, TrackOpTypes.GET, key)   // ① 先登记依赖
}
if (isShallow) return res                // ② 浅层模式到此为止
if (isObject(res)) {
  return isReadonly ? readonly(res) : reactive(res)  // ③ 是对象就再包一层
}
```

由此得三条推论，每一条都能解释你看到的现象：

- **推论 A（成本与「访问次数 × 层级」成正比，不是与对象体积成正比）**：OpenLayers 的 Map、图层、Feature、坐标数组，在一次渲染/交互里被读成千上万次；每一次读都要进 `track()`，往依赖集合里塞/查订阅者。这就是 `flushJobs` 能把微任务队列灌满的原因。Vue 3.5 的发布博客也侧面承认这条路曾经多贵：3.5 重构响应式系统后**内存占用 −56%**，并「优化了大型、深层响应式数组的追踪，某些场景快 10 倍」。
- **推论 B（`===` 会破，不只是慢）**：文档明说「从 `reactive()` 返回的代理尽管行为上表现得像原始对象，但我们通过 `===` 运算符还是能够比较出它们的不同」。OpenLayers 内部大量用**对象身份**做索引与比对（找 feature、比对事件 target、按对象做缓存键）。代理版与原始版混用，就会出现「同一个对象，找不到自己」。`markRaw` 文档里那条「**对象身份风险**」警告说的正是这件事。
- **推论 C（为什么会「卡死」而不是「慢一点」）**：响应式追踪跑在 JS 主线程的同步执行路径里，追踪本身又产生微任务；微任务队列排空之前浏览器没有空隙画帧、响应输入。所以用户感知是「死了」，不是「有点卡」——两者在排查方向上完全不同。

## 三、为什么官方不默认浅层：默认值的定价

官方一共给了四把手术刀，文档里都写了它们「该用在哪」：

| API | 文档原话（要点） |
| --- | --- |
| `shallowRef()` | 内部值「原样存储和暴露，不会被深层递归地转为响应式」；「常常用于对大型数据结构的性能优化或是与外部的状态管理系统集成」 |
| `shallowReactive()` | 只有根级属性响应式，值原样存储 |
| `triggerRef()` | 「强制触发依赖于一个浅层 ref 的副作用」，用于浅层引用内部值深度变更之后 |
| `markRaw()` | 「将一个对象标记为不可被转为代理」；并点名「有些值不应该是响应式的，例如**复杂的第三方类实例**」 |
| `toRaw()` | 「临时读取而不引起代理访问/跟踪开销」；`toRaw(reactiveFoo) === foo` 为 `true` |

文档在「与外部状态系统集成」一节给出的整合思路是：「将外部状态放在一个 `shallowRef` 中……当外部状态改变时，替换此 ref 的 `.value` 才会触发更新。」

**反问一**：既然 Proxy 更贵，Vue 为什么不干脆默认浅层响应式？  
（自己先答再看下一段）

> 自答方向：框架的默认值是**按最常见场景定价**的，不是按「最优」定价。常见场景是「小而深的普通 JS 对象」，深层响应让用户不必手工标注每一处嵌套变更——这是 Vue「低侵入」卖点的一部分。GIS/WebGL 引擎实例是少数派，官方不为此改默认契约，而是发一张「豁免声明」（`markRaw`），把判断责任交回给写代码的人。**默认值不是承诺，是概率。**

## 四、可迁移的判据：响应式的边界 = 变更通知的所有权边界

抛开 Vue 记一条规则：**问「这个对象的变更通知由谁发出？」**

| 变更通知由谁发出 | 该放哪 | 理由 |
| --- | --- | --- |
| 引擎自己发事件（OL 的 `moveend`/`change`、Cesium 的相机事件） | `shallowRef` / `markRaw` + 订阅事件，只把结果写回 Vue 侧的小状态 | 它本来就是自己的状态机，Vue 只需要「指针 + 事件」 |
| 你的业务数据（选中的对象、筛选条件、弹窗开关） | `reactive` / `ref` 深响应 | 这本来就是 Vue 的所有权范围 |

把这条判据套到常见前端集成对象：地图实例、Cesium Viewer、图层数组、WebSocket 连接、图表实例——凡是「有自己生命周期与事件」的引擎对象，都该待在响应式边界之外。**边界划错是设计问题，不是性能问题**；3.5 快 10 倍也不改变这一点。

**反问二**：如果 3.5 已经把深层响应式数组提速 10 倍、内存降 56%，上文那种卡顿还会发生吗？  

> 自答方向：会。常数优化不改变访问次数随层级线性增长的结构，也不改变 `===` 与对象身份的语义——而且身份错乱的那一半根本与快慢无关。**把语义 bug 当性能 bug 治，会得到一个「变快了但偶发失灵」的系统。**

## 五、跨学科联想

**1）泄漏抽象律（Joel Spolsky, 2002）**：抽象试图把底层成本和语义藏起来，但成本总会从缝隙里回来。Proxy 让你以为 OpenLayers 对象就是普通响应式数据，泄漏出去的两样东西恰好是**访问次数**和**对象身份**——正好对应推论 A 与 B。

**2）GIS 里的同构案例**：Web Mercator（EPSG:3857）也是一次「看起来免费」的转换——把椭球面拉成平面的代价是**面积失真按 1/cos²φ 放大**（纬度 60° 就是 4 倍）。EPSG:3857 常被误称为「坐标系」，实质是**投影**——任何「透明」的转换，背后都有一本先记账、后付账的账本。

值得内化的不是「Proxy 别包地图」这条结论，而是这个提问姿势：**这次转换替我付了什么？账记在谁头上？** 下次遇到新的框架、新的封装，你都能自己重算一遍——这就是把知识放到了可迁移的那一层。

## 六、落地动作（约 10 分钟）

在任意使用 Vue 的地图/可视化项目里 grep：`reactive(`、`ref(`、`shallowRef(`、`markRaw(`，把「外部引擎实例」逐个标出来（map / Cesium viewer / 图层数组 / WS 连接 / 图表实例），每个写一句「变更通知由谁发出」。标完你就知道同类隐患还有几个没拆。

## 七、检验问题（各 1–3 句作答）

**Q1.** 设 `const state = reactive({ map: new ol.Map({...}) })`，`olMap` 是最初那个实例。判断并说明：① `state.map === olMap` 是 `true` 还是 `false`；② 执行 `state.map.getSize()` 时，Vue 的 `track()` 被调用了几次（0 次 / 恰好 1 次 / 多次）？为什么？

<details>
<summary>参考答案（先自测再展开）</summary>

① **`false`**：`state.map` 是经过 reactive 代理的（且 get 时可能对嵌套对象再包装），与原始 `olMap` 不是同一引用。  
② **至少 1 次（对 `map` 这一层属性的 get）**；若 `getSize()` 内部继续读取响应式代理上的其他属性，还会产生更多次 track。OpenLayers 一次调用往往触发大量属性访问，因此总次数通常是**多次**，这也是卡顿的来源之一。

</details>

**Q2.** 只改一处：把地图实例放进 `shallowRef`。此后 OpenLayers 内部发生平移（地图中心变了），依赖这个 ref 的模板会重新渲染吗？若不会，写出一行能让它「按需」重新渲染的 API 调用。

<details>
<summary>参考答案</summary>

**不会自动重新渲染**：`shallowRef` 不追踪 `.value` 内部的深层变更。  
若你仍要在中心变化后更新 UI，可以：在监听 `moveend` 等事件后更新**另外的**响应式业务状态；或在确有需要的少数场景调用 **`triggerRef(mapRef)`** 强制触发依赖该 ref 的副作用。

</details>

**Q3.** `markRaw(olMap)` 与 `shallowRef(olMap)` 都能止血，但语义不同。请说明差别，并给出一个「只有其中一种能解决」的具体情形。

<details>
<summary>参考答案</summary>

- **`shallowRef`**：ref 本身是响应式的，**.value 的替换**会触发更新；适合「整块替换引擎实例」。
- **`markRaw`**：对象永远不会再被 `reactive()` 递归代理；适合实例会被**塞进**某个深层 `reactive` 对象、你必须保证身份不变的场景。

**只有 `markRaw` 更贴切的情形**：第三方库把实例存进你传入的 `reactive` 配置对象里，你无法控制赋值路径，只能保证该实例「永不被代理」，否则 `===` 失效。

</details>

## 参考来源

1. Vue 官方文档（中文）· 深入响应式系统 —— Proxy 与 getter/setter 的分工、`===` 差异、「与外部状态系统集成 → shallowRef」：<https://cn.vuejs.org/guide/extras/reactivity-in-depth>
2. Vue API（中文）· 响应式：进阶 —— `shallowRef` / `triggerRef` / `toRaw` / `markRaw`，含「对象身份风险」警告：<https://cn.vuejs.org/api/reactivity-advanced.html>
3. Vue API（中文）· 响应式：核心（`reactive` 深度响应式）：<https://cn.vuejs.org/api/reactivity-core.html>
4. vuejs/core 源码 `baseHandlers.ts` —— get 陷阱「先 track，再 `isObject(res) → reactive(res)`」：<https://github.com/vuejs/core/blob/main/packages/reactivity/src/baseHandlers.ts>
5. Vue 官方博客 · Announcing Vue 3.5（2024-09-01）—— 响应式系统内存 −56%、大型深层响应式数组追踪最快 10×：<https://blog.vuejs.org/posts/vue-3-5>
6. MDN（中文）· Proxy：<https://developer.mozilla.org/zh-CN/docs/Web/JavaScript/Reference/Global_Objects/Proxy>
7. Joel Spolsky · The Law of Leaky Abstractions（2002-11-11）：<https://www.joelonsoftware.com/2002/11/11/the-law-of-leaky-abstractions/>