---
{
  "title": "Oracle Cloud 大阪 A1 实战：WSL 自动申请与 Ubuntu 部署",
  "date": "2026-12-05T12:00:00+08:00",
  "lastmod": "2026-12-06T00:00:00+08:00",
  "draft": false,
  "categories": [
    "网站"
  ],
  "tags": [
    "Oracle Cloud",
    "Ubuntu",
    "WSL",
    "网络",
    "2026"
  ]
}
---

这次我用 Windows 上的 Ubuntu WSL 定时申请 OCI 大阪区的 Ampere A1 实例。最终成功创建的配置是 **2 OCPU、12 GB 内存、50 GB 启动盘**，镜像选 Ubuntu 24.04 LTS Minimal ARM64。后续给 3x-ui 配置了域名 HTTPS，并用 OCI 网卡安全组和 Ubuntu 防火墙分别管理入口。文中的 IP、域名和用户名均为示例。

## 在 WSL 准备 OCI CLI

1. 在 Windows PowerShell 运行 `wsl --list --verbose`，确认准备用哪一个发行版。这次使用的是 `Ubuntu-22.04`，下面的 Linux 命令都在这个发行版里运行。
2. 在 OCI 控制台打开自己的用户资料，进入 **API keys → Add API key**，下载 API 签名私钥。将配置预览保存为 WSL 的 `~/.oci/config`。预览里的 `user`、`tenancy`、`fingerprint` 和 `region` 原样保留，`key_file` 改成 WSL 内的私钥绝对路径。
3. 用 `chmod 700 ~/.oci` 和 `chmod 600 ~/.oci/config ~/.oci/oci_api_key.pem` 设置权限。用 `openssl pkey -in ~/.oci/oci_api_key.pem -pubout -outform DER | openssl md5 -c` 核对指纹，输出应与配置预览一致。
4. 准备实例登录用的 SSH 密钥。如果 WSL 已有可用密钥对，可以复用，也可以用 `ssh-keygen -t ed25519` 生成一对。申请实例时提供的是 SSH 公钥，OCI API 签名私钥和 SSH 登录私钥分别留在原处。 [Oracle API 签名密钥说明](https://docs.oracle.com/en-us/iaas/Content/API/Concepts/apisigningkey.htm)

我把 OCI CLI 安装在独立的 Python 虚拟环境里。Ubuntu 22.04 缺少 `venv` 支持时，先装发行版的 `python3-venv`。鉴权通过后，用只读查询核对主区域、可用域、现有实例和公网子网，再开始申请。

```bash
python3 -m venv ~/ocicli
~/ocicli/bin/python -m pip install oci-cli
~/ocicli/bin/oci iam region-subscription list --output table
```

先读列表再决定参数。下面的 `COMPARTMENT` 是要创建实例的区间 OCID，默认根区间可以用 tenancy OCID。若列表里同时有公有、私有子网，手工指定已有的公网子网。要通过公网 SSH，还应确认该子网允许分配公网 IP，并有通往 Internet Gateway 的路由。

```bash
OCI="$HOME/ocicli/bin/oci"
COMPARTMENT='<区间 OCID>'
"$OCI" iam availability-domain list --compartment-id "$COMPARTMENT" --output table
"$OCI" network subnet list --compartment-id "$COMPARTMENT" --all \
  --query 'data[].{name:"display-name",id:id,private:"prohibit-public-ip-on-vnic"}'
"$OCI" compute instance list --compartment-id "$COMPARTMENT" --all \
  --query 'data[].{name:"display-name",shape:shape,state:"lifecycle-state"}'
```

Always Free A1 需要在账号的主区域申请。按 Oracle 文档，A1 免费用量为每月合计 **1,500 OCPU 小时、9,000 GB 小时**，相当于一台 **2 OCPU、12 GB** 实例持续运行。A1 上 1 OCPU 对应 1 个 ARM 核心，也就是 1 个 vCPU。启动盘计入账号的 Always Free 块存储额度。按量付费账号还要留意账号内其他资源与出站用量。 [Always Free 额度](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) · [OCI 实例规格](https://docs.oracle.com/en-us/iaas/Content/Compute/References/computeshapes.htm)

## 给申请脚本加上停机条件

我使用了 `oracle-cloud-a1-grab` 的轮询脚本。部署时检查了两处实现：仓库版本的 `DRY_RUN=1` 实际会调用 `oci compute instance launch`，一键安装器还会停用部分宿主机定时器。我单独安装 OCI CLI，并将本地脚本的预检改为只读。 [仓库源码](https://github.com/FBX-Dev/oracle-cloud-a1-grab)

把仓库克隆到 WSL 内部后，复制配置模板，填写经过只读核对的区间、子网和 SSH 公钥。以下是本次配置的主要字段。镜像在下一节核对完再填。

```bash
git clone https://github.com/FBX-Dev/oracle-cloud-a1-grab.git ~/a1grab
cd ~/a1grab
cp config.example.sh config.sh
chmod 600 config.sh
```

```bash
COMPARTMENT='<区间 OCID>'
SUBNET='<大阪公网子网 OCID>'
IMAGE='<Ubuntu Minimal ARM64 镜像 OCID>'
OCPUS=2
MEMGB=12
INTERVAL=900
JITTER=0
REST_PCT=0
SSH_PUBKEY_FILE="$HOME/.ssh/id_rsa.pub"
```

我在本地副本加了三层检查。进入申请循环前用 `flock` 保证只有一个进程。发出创建请求前写 `LAUNCH_PENDING`，遇到明确的容量不足才清除并继续等待。拿到实例 OCID 后立即写 `SUCCESS`，再查公网 IP。脚本在请求超时后会停在待确认状态，需要去控制台核对实例和启动盘，再决定是否恢复。改配置时先停止任务，确认没有待确认请求，等到下一次允许提交的时间再重新启动。

前后试过 1 OCPU / 6 GB 和 2 OCPU / 12 GB，也升级过 Pay As You Go。升级后的首轮仍然容量不足，后来一次正常轮询才创建成功。账号升级和更换规格都只是这次实际经历，单凭这组记录无法量化它们对容量的影响。

### Windows 后台运行和通知

在 **任务计划程序 → 创建任务** 中，触发器选择当前用户登录时，操作选择启动 `wsl.exe`，参数填 `-d Ubuntu-22.04 --exec bash /home/clouduser/a1grab/grab.sh`。路径和 Linux 用户名按实际替换。设置中将重复实例策略设为「不启动新实例」，并取消默认执行时长限制。电脑休眠或关机时轮询暂停。只启用 WSL 内的 systemd 服务无法保证发行版持续在运行。 [Microsoft WSL systemd 说明](https://learn.microsoft.com/en-us/windows/wsl/systemd/)

```powershell
wsl -d Ubuntu-22.04 -- tail -f /home/clouduser/a1grab/grab.log
wsl -d Ubuntu-22.04 -- cat /home/clouduser/a1grab/RESULT.txt
```

通知可以单独测试。在 Server 酱 Turbo 获取 SendKey 后，把带固定标题的地址保存为 `~/a1grab/notify_url`，文件权限设为 `600`。示例格式为 `https://sctapi.ftqq.com/你的SENDKEY.send?title=OCI+A1+Update`。脚本优先检查 `pushplus_token`，切换渠道时把之前的非空配置移开。PushPlus 发送方未实名时，官方接口返回 `905`。在 WSL 运行 `~/a1grab/notify.sh '测试' 'OCI 状态提醒'` 后，再看微信是否实际收到消息。仓库的通用 `notify_url` 直接请求固定地址，因此每次通知正文相同，实例详情仍以 `RESULT.txt` 为准。 [Server 酱文档](https://sct.ftqq.com/docs/) · [PushPlus 返回码](https://www.pushplus.plus/doc/guide/code.html)

## 固定 ARM 镜像与 SSH 用户

从 OCI 镜像目录选定大阪区的 `Canonical-Ubuntu-24.04-Minimal-aarch64`，用镜像 OCID 固定具体版本，并通过 OCI API 检查与 `VM.Standard.A1.Flex` 的兼容性。Ubuntu 平台镜像的默认用户是 `ubuntu`。如果想用自己的名字，给创建请求加 `--user-data-file`，用 cloud-init 创建用户并写入公钥。单改脚本里打印登录命令的用户名，不会在实例里创建账号。 [OCI Ubuntu 镜像目录](https://docs.oracle.com/en-us/iaas/images/ubuntu-2404/) · [OCI LaunchInstance CLI](https://docs.oracle.com/en-us/iaas/tools/oci-cli/latest/oci_cli_docs/cmdref/compute/instance/launch.html)

```bash
IMAGE='<大阪镜像 OCID>'
"$OCI" compute image get --image-id "$IMAGE" \
  --query 'data.{name:"display-name",state:"lifecycle-state"}'
"$OCI" compute image-shape-compatibility-entry get \
  --image-id "$IMAGE" --shape-name VM.Standard.A1.Flex
```

本地调整后的脚本在创建请求里明确传入 `--boot-volume-size-in-gbs 50`，并把下面这类 cloud-config 文件通过 `--user-data-file` 交给 OCI。例子保留 `ubuntu` 作为备用登录用户，`clouduser` 用已有的 SSH 公钥登录。公钥那一行要替换成实际值。

```yaml
#cloud-config
ssh_pwauth: false
disable_root: true
users:
  - default
  - name: clouduser
    shell: /bin/bash
    lock_passwd: true
    groups: [sudo]
    sudo: "ALL=(ALL) NOPASSWD:ALL"
    ssh_authorized_keys:
      - "<填入一整行 SSH 公钥>"
```

实例创建后，我先从 WSL 登录确认 cloud-init 完成，再把 Windows 的 `id_rsa.pub` 追加到该用户的 `~/.ssh/authorized_keys`，从 PowerShell 验证原生 SSH。这样两个环境各用各自的私钥。

如果两把公钥不同，可以用已能登录的 WSL 连接添加 Windows 公钥。在 WSL 里通过 `/mnt/c/Users/` 读取 Windows 文件，服务器端追加前检查重复。

```bash
tr -d '\r' < '/mnt/c/Users/你的Windows用户名/.ssh/id_rsa.pub' |
  ssh -i ~/.ssh/id_rsa clouduser@203.0.113.10 '
    umask 077
    mkdir -p ~/.ssh
    chmod 700 ~/.ssh
    touch ~/.ssh/authorized_keys
    chmod 600 ~/.ssh/authorized_keys
    IFS= read -r key
    [ -n "$key" ] && { grep -Fxq -- "$key" ~/.ssh/authorized_keys ||
      printf "\n%s\n" "$key" >> ~/.ssh/authorized_keys; }
  '
```

```powershell
ssh.exe -i "$env:USERPROFILE\.ssh\id_rsa" clouduser@203.0.113.10
```

## 新服务要检查两层防火墙

这次遇到的情况是，3x-ui 在 VPS 本机能返回 HTTP 200，从公网却打不开。OCI 网卡关联的安全规则和 Ubuntu 的 `iptables` 都没有放行面板端口。解决时给网卡挂了专用 NSG，只添加用途明确的入站规则，再在 Ubuntu 把对应规则放到默认拒绝规则之前，并用 `netfilter-persistent` 保存。 [OCI NSG 入站规则](https://docs.oracle.com/en-us/iaas/Content/Network/Concepts/manage-nsg-security-rules.htm)

OCI 里进入 **Networking → Virtual Cloud Networks → 选中 VCN → Network Security Groups**，创建一个服务用 NSG。再从实例详情进入 **Attached VNICs → 主网卡**，把这个 NSG 挂上去。新增规则时填写 **Ingress、Stateful、来源 CIDR、协议和目标端口**，源端口留空。管理面板只供自己使用时，可填自己的公网 IPv4 加 `/32`，或者直接走 SSH 隧道。确实需要公网访问的服务才用 `0.0.0.0/0`。

下表把同一类放行操作合并了。端口是本次配置示例，实际以 `sudo ss -lntup` 的结果为准。能导入订阅只证明订阅端口可达，节点仍需要各自的入站端口。

| 用途 | OCI 入站协议和目标端口 | Ubuntu 处理 |
| --- | --- | --- |
| Let's Encrypt HTTP-01 | TCP 80 | 放行供签发和续期 |
| 3x-ui 管理面板 | TCP 38866 | 需要公网管理时放行，启用 HTTPS |
| 3x-ui 订阅 | TCP 2096 | 供其他设备拉订阅时放行，启用 HTTPS |
| VLESS TCP REALITY | TCP 443 | 放行实际监听端口 |
| Hysteria 2 | UDP 27747 | 放行实际监听端口 |
| Hysteria 2 跳跃范围 | UDP 44000–45000 | 仅在 Xray 只监听 27747 且已配置跳跃时，将范围转发到 27747 |

Ubuntu 使用 `iptables` 时，同一个模板可以处理单端口。运行前用 `sudo iptables -S INPUT` 看现有规则。这里以 TCP 订阅端口为例，UDP 服务把 `proto` 和 `port` 改成对应值。

```bash
proto=tcp
port=2096
sudo iptables -C INPUT -p "$proto" --dport "$port" -j ACCEPT 2>/dev/null ||
  sudo iptables -I INPUT 1 -p "$proto" --dport "$port" -j ACCEPT
sudo netfilter-persistent save
```

端口跳跃那一行需要额外处理。我先确认网卡和监听：`ip -4 route show default` 用来查流量进入的网卡名，`sudo ss -lunp` 确认 Xray 仍只监听 UDP `27747`。随后在该网卡的 `nat/PREROUTING` 增加 UDP 范围重定向。下面的 `eth0` 要换成服务器实际网卡，执行前先用 `sudo iptables -t nat -S PREROUTING` 检查有无重复或冲突规则。

```bash
sudo iptables -t nat -A PREROUTING -i eth0 -p udp \
  --dport 44000:45000 -j REDIRECT --to-ports 27747
sudo netfilter-persistent save
```

3x-ui 的 HY2 入站保留主端口 `27747`，UDP Hop 填 `44000-45000`。刷新订阅或重导链接后，在客户端确认跳跃范围字段有值。服务端可用 `sudo iptables-save -c` 查看转发和放行规则的计数是否都增加。客户端只填了主端口时仍然可用固定端口。

### 给管理面板和订阅切换到 HTTPS

签发前检查 `dig +short A panel.example.com` 指向 VPS，且没有指向别处的 AAAA 记录。两层防火墙放开 TCP 80，`sudo ss -lntp` 确认该端口没有其他应用监听。在 `x-ui` 菜单进入 **SSL Certificate Management → Get SSL (Domain)** 签发，或使用已安装的 acme.sh 直接申请。证书签发成功后，在面板设置指定 `fullchain.pem` 和 `privkey.pem`，也能在订阅设置中单独指定同一组文件。某些版本的 `x-ui cert` 会同时设置面板和订阅证书，切换前后要分别检查两个服务。

续期保留 TCP 80 供 HTTP-01 验证。我用 acme.sh 的 `--install-cert` 把证书安装到固定文件，并通过 `--reloadcmd 'systemctl restart x-ui.service'` 在续期后重新加载。仅自己管理时，也可以使用 SSH 本地端口转发来访问面板。 [3x-ui 证书说明](https://github.com/MHSanaei/3x-ui/blob/main/docs/content/docs/en/config/ssl-certificates.mdx) · [Let’s Encrypt 验证方式](https://letsencrypt.org/docs/challenge-types/)

在外部设备运行 `curl -I 'https://panel.example.com:38866/面板路径/'`，不要加 `-k`，这样同时检查证书信任、域名和 HTTPS 响应。订阅测试要用完整链接，避免把包含客户端标识的订阅 URL 贴进日志或截图。如果面板仍在用 HTTP，浏览器打开 HTTPS 时会直接握手失败。此时先在服务器本机确认监听协议，再看防火墙。

### 服务已运行但客户端打不开

| 现象 | 先检查什么 |
| --- | --- |
| VPS 本机访问正常，公网超时 | 先看监听地址，再核查 OCI NSG 和 Ubuntu 防火墙是否都放行正确协议 |
| HTTP 可以打开，HTTPS 握手失败 | 核对浏览器协议和该端口实际绑定的证书 |
| 订阅更新成功，节点连接超时 | 检查节点自己的监听端口、TLS 域名、认证和混淆。TCP 能建立连接只证明端口可达 |
| 固定 UDP 端口能连，跳跃才失败 | 检查客户端是否导入跳跃范围，以及服务器是否真的收到并重定向这些 UDP 包 |
| 手机客户端正常，软路由部分网站打不开 | 同一网络下先用固定端口核对内核和导入参数。如果部分网站已显示 VPS 的出口，再看域名分流、DNS 和软路由命中日志 |

验证时，每次只动一个设置。先固定端口测试一次，再打开端口跳跃。看分流时直接访问目标网站，网页检测工具里的单条 `Failed to fetch` 还可能是测试请求本身失败。 [Hysteria 2 端口跳跃说明](https://v2.hysteria.network/docs/advanced/Port-Hopping/)
