---
{
  "title": "Oracle Cloud 免费账号申请：注册、A1 无容量与 PAYG 升级",
  "date": "2026-12-05T11:59:00+08:00",
  "lastmod": "2026-12-06T00:00:00+08:00",
  "draft": false,
  "categories": [
    "网站"
  ],
  "tags": [
    "Oracle Cloud",
    "OCI",
    "服务器",
    "网络",
    "2026"
  ]
}
---

我这次先注册了 Oracle Cloud 免费账号，主区域选大阪。注册完成后，Ampere A1 多次返回 `Out of host capacity`。后来升级到 Pay As You Go（PAYG，按量付费），首轮依旧没有容量，等到后续一轮才拿到 2 OCPU、12 GB 内存的实例。这里记录的是账号注册、银行卡验证和升级流程。实例自动申请和系统配置接在[大阪 A1 部署记录](/posts/oracle-cloud-a1/)。

> **注册和升级都先关闭代理或 VPN。** 从打开 Oracle 页面、填写表单，到提交银行卡验证，尽量在同一条稳定的网络上完成。用电脑时也检查浏览器代理和路由器分流规则，避免关了客户端，Oracle 页面仍经过代理。这条来自 X 上的注册和升级实操经验。Oracle 官方说明以有效的联系方式、账单信息和支付方式为准，网络直连只是减少一个排查变量。 [X 注册记录](https://x.com/niaoshu/status/2127018047257080216) · [X 注册与升级经验](https://x.com/LanzhiAI/status/2128675306097848813) · [Oracle Free Tier FAQ](https://www.oracle.com/cloud/free/faq/)

## 一、注册前准备什么

| 准备项 | 怎么选 |
| --- | --- |
| 邮箱和手机号 | 用能正常收邮件、能完成验证的常用邮箱，以及自己的有效手机号。社区有人用 Gmail，也有人用 QQ 邮箱。能顺利收验证邮件比跟着帖子换邮箱更重要。 |
| 联系与账单信息 | 使用真实姓名、住址和邮编。银行卡账单地址按发卡行记录核对。遇到只接受拉丁字母的字段，按页面要求转写，地址含义保持一致。 |
| 银行卡 | 准备受支持的信用卡，或可按信用卡方式进行线上验证的借记卡。Oracle FAQ 排除了需要 PIN 的借记卡以及虚拟卡、单次卡和预付卡。 |
| 网络 | 先用稳定的家庭网络或移动数据直连，关闭代理和 VPN。X 上有人用手机流量、无痕窗口通过，也有人直连后仍遇到错误，所以浏览器、卡种和网络都不保证通过。 |
| 主区域 | 提前想好将来放 A1 的区域。Home Region 注册后无法更改，Always Free 的计算实例要在主区域创建。主区域可以选大阪或其他页面列出的区域，联系国家和账单地址仍按自己的真实资料填写。 |

Oracle Free Tier FAQ 说明每人限一个 Free Trial 或 Always Free 账号。申请出了问题，先修正本次申请的表单信息或联系支持。 [Oracle 注册指南](https://docs.oracle.com/en-us/iaas/Content/GSG/Tasks/signingup_topic-Sign_Up_for_Free_Oracle_Cloud_Promotion.htm) · [Oracle Free Tier FAQ](https://www.oracle.com/cloud/free/faq/)

## 二、正式注册 Free Tier

1. 直连打开 [Oracle Cloud 注册入口](https://signup.oraclecloud.com/)，填写国家或地区、姓名和邮箱，完成人机验证，然后点 **Verify my email**。
2. 打开 Oracle 发来的验证邮件，在有效期内点击链接回到注册表单。填登录密码和 **Cloud Account Name**，再选择 **Home Region**。把账号名记下来，登录云控制台时会用到。
3. 填写地址、电话等资料。银行卡表单里的姓名、地址和邮编按发卡行留存的信息核对。帖子里有人用中文地址、部分字段用拼音，也有人用完整英文转写。以提交页面支持的格式和真实账单地址为准。
4. 选择 **Add payment verification method → Credit Card**，填卡片信息并提交验证。注册时可能出现一笔小额临时预授权。Oracle 文档给出的常见金额是 **1 美元或等值货币**，撤销何时显示在账单上取决于发卡行。
5. 阅读条款并提交免费试用申请。等收到欢迎邮件或控制台可用，再登录确认 **Home Region** 和账号状态。

如果银行卡验证被拒，先查发卡行是否放行线上或跨境授权，再核对姓名、地址和邮编。若页面只显示社区常说的「ABC」一类笼统错误，先保留完整提示和发生时间。仅凭这个提示无法判断是代理、银行卡还是账号验证环节出了问题。 [X 注册成功记录](https://x.com/niaoshu/status/2127018047257080216) · [X 注册失败记录](https://x.com/changgui_wang/status/2122507767156220368) · [Oracle 支付方式与预授权说明](https://docs.oracle.com/en-us/iaas/Content/Billing/Tasks/changingpaymentmethod.htm)

## 三、账号有免费额度，但 A1 无容量

注册成功后，在控制台切到主区域，进入 **Compute → Instances → Create instance**。规格选 **Ampere → VM.Standard.A1.Flex**，核对 **Always Free-eligible** 标记。可以先试 **1 OCPU / 6 GB**，也可以按实际需要申请 **2 OCPU / 12 GB**。创建前先查账号现有的 A1 和块存储用量。Oracle 文档当前列出的 A1 免费用量是每月 **1,500 OCPU 小时和 9,000 GB 小时**，同一账号的用量合计计算。 [Always Free 资源说明](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)

- **`Out of host capacity`** 表示选中的可用域目前没有可用主机容量。主区域有多个可用域的话可以换一个试，也可以间隔一段时间再申请。
- **`LimitExceeded` 或配额相关提示**先到 **Limits, Quotas and Usage** 核对上限和已有资源。遇到创建失败、拒绝或超时，先查实例列表和启动卷列表，避免重复提交。
- **持续缺容量时再评估 PAYG**。Oracle 说明 PAYG 和 Always Free 账号适用的容量限制不同。升级是一个选项，仍可能遇到缺容量。我这次升级后第一次照样失败，后续轮询才成功。 [Oracle Free Tier FAQ](https://www.oracle.com/cloud/free/faq/) · [Oracle 容量不足说明](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)

## 四、手动升级 Pay As You Go

升级前先停掉 WSL 计划任务、定时脚本等任何自动创建实例的流程，核对有没有尚未确认的请求。**升级时也保持 VPN 和代理关闭**，再登录同一个 Oracle 控制台。

1. 从 **Billing & Cost Management → Billing → Upgrade and Manage Payment** 进入。如果菜单显示不同，可用控制台搜索 **Upgrade**，或从首页的升级入口进入。
2. 核对当前计划、账户信息和付款方式。可以尝试沿用注册时的卡，需换卡时从 **Change Payment Method** 进入。Oracle 文档写到升级通常会做 **100 美元或等值货币**的临时预授权。预授权按银行流水观察，后续实际 OCI 使用费则在云账单里核对。
3. 选择 **Pay As You Go**，核对 **Individual** 或企业账户类型、账单资料与条款并提交。如果页面或发卡行要求进一步验证，按页面流程完成。
4. 回到控制台等 **Plan Type** 从 **Free Tier** 变为 **Pay As You Go**，再恢复实例申请。邮件可以作为辅助确认。社区经验里的等待时间因账号而异。

按量付费账号仍可使用适用的 Always Free 额度。超出额度或创建了其他计费资源会产生费用。升级前后都可以用价格表核对具体项目。 [X 的 PAYG 操作记录](https://x.com/Laosan186/status/2127355553487929600) · [Oracle 账户升级与支付方式](https://docs.oracle.com/en-us/iaas/Content/Billing/Tasks/changingpaymentmethod.htm) · [Oracle 价格表](https://www.oracle.com/cloud/price-list/)

## 五、升级后设预算告警，再申请实例

先从控制台搜索 **Budgets**，新建按月预算。若想覆盖根区间及其子区间，在 **Budget Scope** 选择 **Compartment**，目标选根区间。按实际币种设置预算，例如页面币种为美元时设 **USD 1**。然后加一条 **Actual Spend → Percentage of Budget → 100%** 的告警规则，并填常看的通知邮箱。预算是到阈值发通知，发信可能滞后，实际账单仍会随资源使用增长。 [X 的预算告警示例](https://x.com/Laosan186/status/2127355553487929600) · [Oracle 创建预算](https://docs.oracle.com/en-us/iaas/Content/Billing/Tasks/create-budget.htm)

部署前把网络和实例设置放在一起检查：

| 项目 | 操作 |
| --- | --- |
| 公网 VCN 和子网 | 有可用的公有子网可以直接复用。没有时，从 **Networking → Virtual Cloud Networks → Start VCN Wizard** 选择 **VCN with Internet Connectivity**，建完核对公有子网和 Internet Gateway 路由。 |
| 规格与系统 | 回到账号主区域，选 **VM.Standard.A1.Flex** 和带 `aarch64` 的 ARM 镜像。我最后用 Ubuntu 24.04 LTS Minimal ARM64 和 50 GB 启动盘。 |
| 公网 IP 和 SSH | 创建时选公有子网、按需开启公网 IPv4、上传自己的 SSH 公钥。选了私有子网时，公网 IP 选项可能不可选。 |
| 提交前复核 | 在 **Review** 核对形状、CPU、内存、启动盘、是否启用额外服务以及费用估算。成功后检查实例记录和公网 IP。 |
| 上线后看账单 | 在 **Cost Analysis** 查看新增用量。CPU、内存之外，还要留意启动盘、其他块存储和公网出站流量。 |

这篇到账号升级和首次申请为止。后续可以接着看[在 WSL 自动申请大阪 A1](/posts/oracle-cloud-a1/)和[在这台 VPS 上部署 Tailscale Peer Relay](/posts/tailscale-peer-relay/)。
