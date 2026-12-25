---
{
  "title": "用 Oracle Cloud 大阪 VPS 部署 Tailscale Peer Relay",
  "date": "2026-12-05T12:01:00+08:00",
  "lastmod": "2026-12-06T00:00:00+08:00",
  "draft": false,
  "categories": [
    "网站"
  ],
  "tags": [
    "Tailscale",
    "Peer Relay",
    "Oracle Cloud",
    "NAS",
    "网络",
    "2026"
  ]
}
---

我有几台 Windows、Android 和 NAS 设备在同一个 Tailscale tailnet。部分设备间的连接只能中继，想试试看大阪的 Oracle Cloud VPS 能否提供一个替代路径。最后用的是 **Peer Relay**，VPS 通过一个独立的 UDP 端口转发 tailnet 内的连接。下文的公网 IP、子网、设备地址及账号均为示例。

## 为什么选 Peer Relay

设备间可直连时，Tailscale 会优先直连。直连失败时尝试 tailnet 内可用的 Peer Relay，随后可以回退到官方 DERP。我的 VPS 已把 TCP 443 分配给别的服务，Peer Relay 只需要一个可达的 UDP 端口，域名证书和自定义 DERP Map 都省下了。如果客户端所在网络限制 UDP，官方 DERP 的回退仍有用。参与中继的设备需要 Tailscale **1.86 或更高版本**。 [Tailscale Peer Relay](https://tailscale.com/docs/features/peer-relay)

## 让 VPS 加入同一个 tailnet

### 1. 安装客户端并给 VPS 授权

按 Tailscale 官方 Ubuntu 24.04 安装说明添加软件源。如果已经添加，安装只需运行 `sudo apt update && sudo apt install tailscale`。检查 VPS 和参与中继的设备都满足版本要求。能修改 tailnet 策略的账号需要 Owner、Admin 或 Network admin 权限。 [Tailscale Linux 安装](https://tailscale.com/docs/install/linux) · [Peer Relay 前置条件](https://tailscale.com/docs/features/peer-relay#prerequisites)

```bash
sudo systemctl enable --now tailscaled
tailscale version
sudo tailscale up --hostname=osaka-peer-relay --accept-dns=false --accept-routes=false
```

用现有 tailnet 的账号打开终端显示的设备授权链接，确认加入。回到 VPS 运行 `tailscale ip -4`，再到后台 **Machines** 确认上线。我这台 VPS 只承担中继，保留原来的 DNS 和路由。由于机器已经有独立维护的 iptables 规则，部署时额外用了 `--netfilter-mode=off`，由我手工管理防火墙。一般部署可沿用 Tailscale 默认模式。

### 2. 启用 Peer Relay 并公布公网端点

```bash
sudo tailscale set --relay-server-port=40000 \
  --relay-server-static-endpoints=203.0.113.10:40000
sudo ss -lunp | grep ':40000'
```

将示例公网 IP 换成 VPS 的真实公网 IPv4。OCI 实例网卡在系统里看到的地址可能是私网地址，显式公布公网端点可以让外网设备知道该往哪里发包。 [Peer Relay 静态端点与防火墙要求](https://tailscale.com/docs/features/peer-relay#static-endpoints)

1. OCI 进入 **Networking → Virtual Cloud Networks → 实例所在 VCN → Network Security Groups**，打开主网卡已绑定的安全组。新增 **Ingress**，保持 **Stateful**，协议选 **UDP**，目标端口填 `40000`。源端口留空。设备公网出口常变时，可以用来源 `0.0.0.0/0`，中继使用权限仍由 tailnet grant 控制。
2. Ubuntu 用 `sudo iptables -S INPUT` 检查现有规则。下例适用于已使用 `iptables` 和 `netfilter-persistent` 的系统。新增规则要排在默认拒绝规则之前。
3. 确认 `ss` 显示 `tailscaled` 在监听。外部连通性可通过 `sudo iptables -L INPUT -n -v -x` 的 UDP 40000 收包计数辅助检查。TCP 端口探测不会验证这条 UDP 规则。

```bash
sudo iptables -C INPUT -p udp --dport 40000 -j ACCEPT 2>/dev/null ||
  sudo iptables -I INPUT 1 -p udp --dport 40000 -j ACCEPT
sudo netfilter-persistent save
```

## 配置 tailnet 的中继授权

在 Tailscale 管理后台的 **Access controls → JSON editor** 中，给已有的策略追加标签所有者和中继 grant，然后在 **Machines** 给 VPS 添加 `tag:peer-relay`。下面是两段配置的最小示例，合并到现有的 `tagOwners` 和 `grants`，保留原有规则。示例将使用范围限定为一个账号所拥有的设备。

```json
{
  "tagOwners": {
    "tag:peer-relay": ["you@example.com"]
  },
  "grants": [
    {
      "src": ["you@example.com"],
      "dst": ["tag:peer-relay"],
      "app": {
        "tailscale.com/cap/relay": []
      }
    }
  ]
}
```

我这次复用了 tailnet 里已有的 `tag:peer-relay` 规则，并明确授权同一 tailnet 内所有设备使用。给机器加标签时，Tailscale 会将设备从个人拥有改为标签拥有。若有多人共用 tailnet，建议按需要限定来源设备。中继 grant 授予的是使用该中继的能力，设备之间能访问哪些服务仍由原来的访问规则决定。 [Tailscale 中继授权说明](https://tailscale.com/docs/features/peer-relay#step-2-create-a-peer-relay-policy)

具体顺序是先在 **Access controls → JSON editor** 保存配置，再到 **Machines → 大阪节点右侧菜单 → Convert to tagged machine**，选择 `tag:peer-relay` 并保存。我的后台已经有这个标签和相关授权，所以只需给新 VPS 加标签。完成后在 **Machines** 的同一行核对 **Peer Relay** 和 `tag:peer-relay`。只有 **Peer Relay** 标记时，还应单独检查 grant 是否匹配这台 VPS。

## 验证连接有没有真的经过大阪

从一台已经加入 tailnet 的设备，向另一台在线设备发起几次 Tailscale ping：

```text
tailscale ping --c=6 --until-direct=false <对端设备名或Tailscale地址>
tailscale status
```

看到 `via peer-relay(…:40000:…)` 才说明这次数据确实经过大阪。实测一组设备先经官方 DERP，再经大阪，最后建立了直连。另一组设备持续经过大阪，延迟约 **310–399 ms**。分段测试时，Windows 到大阪约 **110–122 ms**，大阪到手机约 **207–269 ms**。两段相加与端到端的观测接近。换成自管中继之后，往返延迟还是取决于两段链路。

| 测试输出 | 含义 |
| --- | --- |
| `via DERP(tok)` | 本次响应走东京官方 DERP |
| `via peer-relay(203.0.113.10:40000:vni:…)` | 本次响应实际经过 VPS 的 UDP 中继 |
| `via <对端地址>:<端口>` 且状态为 `direct` | 两端完成直连 |
| 一直超时 | 先确认两端在线、位于同一 tailnet，且访问策略允许互访 |

选两台实际需要互联的设备测试，目标可以是 NAS 或手机的 Tailscale 地址。开始几次 ping 可能先走 DERP，也可能很快从中继切换到直连。如果始终只走 DERP，按顺序核对两端版本、标签和 grant、VPS 监听、OCI 和 Ubuntu 的入站规则，以及客户端网络能否发出 UDP。

测延迟时，可以从 VPS 分别 ping Windows 和手机，再和 Windows 到手机的实测比较。我的手机侧链路明显比 Windows 侧慢，当时 VPS 没有明显的资源压力。让手机换成 Wi-Fi 或移动数据各测一次，可以进一步缩小问题范围。

## 访问 NAS 的局域网 IP 还需要子网路由

如果要用 `192.168.50.223` 这类 NAS 局域网地址，留在 NAS 所在网络的 Tailscale 子网路由器需要发布 `192.168.50.0/24`，并在后台批准该路由。大阪 Peer Relay 转发的是设备之间的 Tailscale 连接，子网路由器才负责把流量送到 NAS。Android 和 Windows 通常会自动接收获批的子网路由，手机作为访问方无需自己发布 NAS 所在网段。 [Tailscale 子网路由](https://tailscale.com/docs/features/subnet-routers)

1. 选一台 NAS 局域网内常开的设备作为子网路由器。先从那台设备确认 NAS 的地址和服务端口可达。Linux 子网路由器需要启用 IP 转发。 [配置子网路由器](https://tailscale.com/docs/features/subnet-routers/how-to/setup)
2. 在这台**局域网设备**发布网段。下面的命令适用于只发布这段的情况。如果已经发布了其他网段，修改时把旧网段一起保留在逗号分隔的列表里。

   ```bash
   sudo tailscale set --advertise-routes=192.168.50.0/24
   ```

3. 到后台 **Machines → 子网路由器 → Edit route settings**，批准该子网路由。如果 tailnet 有访问控制限制，确认手机所属的设备可以访问这个地址范围。
4. 在 Windows PowerShell 用 `Find-NetRoute -RemoteIPAddress 192.168.50.223` 查看选中的接口。如果显示 `Tailscale` 和对应的网段，就确认 Windows 经过了子网路由器。手机端再用同一个地址、协议和端口复测。

Windows 能访问而手机不能时，先让两端使用完全相同的地址和端口。手机可以暂时关 Wi‑Fi，用移动数据保留 Tailscale 再试。如果换网络就恢复，检查 Wi‑Fi 的网段是否和 NAS 网段重叠。如果仍失败，再检查浏览器或 NAS App 是否被 Android 的 Tailscale 应用分流排除。

## 停用中继

在 VPS 执行 `sudo tailscale set --relay-server-port=""`，用 `ss` 确认 UDP 40000 停止监听，再撤销 OCI 和 Ubuntu 两边针对此端口的放行规则。如果标签专用于这台机器，也可以在后台清理标签和过期 grant。 [停用 Peer Relay](https://tailscale.com/docs/features/peer-relay#disable-peer-relay)
