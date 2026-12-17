export interface TroubleshootGuideItem {
  category: string;
  keywords: string[];
  reason: string;
  solutions: string[];
  summary: string;
  symptoms: string[];
  tip?: string;
  title: string;
}

export interface OnboardingStepItem {
  step: string;
  summary: string;
  tips: string[];
  title: string;
}

export interface IneligibleReasonItem {
  action: string;
  code: string;
  meaning: string;
}

export interface ProxyScoreRuleItem {
  detail: string;
  dimension: string;
  maxScore: number;
}

// 常用快捷检索关键字
export const QUICK_SEARCH_TAGS = [
  '动态 IP',
  '代理',
  'redirect_uri',
  'invalid_grant',
  'refresh_token',
  'access_denied',
  '免费号',
  '封禁',
  '要求验证',
  '缺少模型',
];

// 常见上号报错与排查指南数据（已对齐星枢自助上号与账号管理流程）
export const TROUBLESHOOTING_GUIDES: TroubleshootGuideItem[] = [
  // 一、网络与代理
  {
    category: '网络与代理',
    title: '动态 IP / 秒切 IP 导致授权或检测失败',
    summary: '一个账号应绑定固定出口 IP，使用会定时轮换的动态代理极易触发风控。',
    keywords: ['动态 IP', 'rotate', 'sesstime', 'lifetime', 'ttl', '粘性会话'],
    symptoms: [
      '代理检测提示「动态 IP」或「出口 IP 与检测时不一致」',
      'OAuth 授权途中因出口 IP 频繁切换触发账号风控或安全验证',
    ],
    reason:
      '带 sesstime、lifetime、ttl、rotate 等轮换参数的代理或「粘性会话」会在到期后更换出口 IP，导致同一会话前后 IP 不一致。',
    solutions: [
      '向代理商确认购买的是「静态住宅 / 静态 ISP / 独享固定 IP」，避免使用轮换或隧道动态代理。',
      '在「自助上号」页面优先从「代理池 ID」下拉框选择已验证可用的静态代理池。',
      '若批量导入数据中自带了动态代理，请先替换为固定公网代理后再导入。',
    ],
    tip: '同一个动态代理池仅换端口或会话名仍会被识别为动态 IP，需更换固定 IP 资源。',
  },
  {
    category: '网络与代理',
    title: '代理格式错误或填写了本机 / 内网地址',
    summary: '独立代理需使用标准公网格式，本机回环和局域网地址无法在服务端连通。',
    keywords: ['格式无法识别', '127.0.0.1', '内网', '407', 'proxy', 'socks5', 'http'],
    symptoms: [
      '提示「格式无法识别」或「代理地址指向本机或内网，已禁止」',
      '代理请求返回 407 认证失败',
    ],
    reason:
      '代理字符串包含多余空格、中文冒号、行尾备注，或误填了本机代理工具地址（如 127.0.0.1:7890、192.168.x.x），后端服务无法访问本地网络。',
    solutions: [
      '确认「独立代理地址」格式为 http://user:pass@host:port 或 socks5://user:pass@host:port，且无多余空格。',
      '若账号密码中含有 @、:、/ 等特殊字符，请先进行 URL 编码或更换为纯字母数字密码。',
      '导入前剔除文件里自带的本机/内网代理字段，改由页面「代理池 ID」或公网独立代理接入。',
    ],
  },
  {
    category: '网络与代理',
    title: '代理出口 IP 重复或已被其他账号占用',
    summary: '同一出口 IP 不建议绑定多个账号，避免关联风控连带封禁。',
    keywords: ['重复', '出口 IP', '已被占用', '独占代理'],
    symptoms: [
      '提示代理或出口 IP 重复、已被其他账号占用',
      '同一批次使用相同代理上号后集中出现风控或封禁',
    ],
    reason:
      '多个账号共用同一出口 IP（包括同一台机器的 HTTP 与 SOCKS5 不同端口）时，单个账号异常容易连累同 IP 下的其他账号。',
    solutions: [
      '为每个待上号账号分配独立且未绑定的固定 IP 代理；上多少个号就准备多少个空闲代理。',
      '若旧账号已停用或淘汰，请先在账号管理中清理释放其占用的代理资源。',
      '若代理刚购买即提示已被他人占用，请联系代理商更换未复用过的独享 IP。',
    ],
  },
  {
    category: '网络与代理',
    title: '代理连不上目标登录接口 / 超时 / 无可用代理',
    summary: '属于代理连通性或资源不足问题，与账号本身无关，更换健康代理即可。',
    keywords: ['ECONNREFUSED', 'ETIMEDOUT', '超时', '连接被拒绝', '没有空闲代理', 'tunnel'],
    symptoms: [
      '提示 ECONNREFUSED、ETIMEDOUT、请求超时或代理拒绝连接',
      '提示代理认证失败或当前代理池无可用空闲代理',
    ],
    reason:
      '代理到期欠费、IP 被回收、未加服务端出口白名单、代理池配额耗尽，或低质量机房代理无法访问 Google 登录接口。',
    solutions: [
      '核实代理未到期、未欠费、用户名密码正确；若代理商限制 IP 白名单，需将服务器出口 IP 加入白名单。',
      '若使用自定义「代理池 ID」，请确认上游代理池已启用且可用节点充足。',
      '更换一条可正常访问 Google 登录接口的静态代理后重新提交。',
    ],
    tip: '若同一批账号同时出现连不上登录接口，通常是代理商整批线路故障或被目标屏蔽。',
  },
  {
    category: '网络与代理',
    title: '代理出口地区不支持',
    summary: '代理出口位于目标平台未开放国家或地区，需切换为美国等支持地区的固定 IP。',
    keywords: ['UNSUPPORTED_LOCATION', '地区不支持', 'region', '香港', '出口地区'],
    symptoms: [
      'User location is not supported for the API use.',
      '提示账号出口地区不被上游支持或所在地区不开放',
    ],
    reason:
      '目标平台会依据代理出口 IP 判断所属地区；中国大陆、香港、澳门、俄罗斯、伊朗等未开放地区会被拦截。',
    solutions: [
      '核对代理实际出口归属地（部分代理商标注地区与实际出口 IP 归属可能存在偏差）。',
      '更换为美国等支持地区的静态住宅或静态 ISP 代理后重新上号或刷新认证。',
    ],
  },

  // 二、OAuth 授权与设备码
  {
    category: 'OAuth 授权',
    title: '回调地址错误 / State 失效 / 授权码过期',
    summary: '必须完整复制授权完成后的 localhost 回调地址，且每个链接仅限单次及时使用。',
    keywords: ['redirect_uri', 'invalid_state', 'state', 'callback', '回调', 'code', 'localhost'],
    symptoms: [
      '提交回调链接时报 invalid_state、redirect_uri_mismatch',
      '提示「回调中没有 code」「缺少 state」或「授权流程不存在 / 已过期」',
    ],
    reason:
      '只复制了部分参数、误贴成了授权链接本身、授权链接超过有效期，或同时开启多个授权窗口导致链接与回调串号。',
    solutions: [
      '浏览器完成授权后会跳转到 http://localhost.../callback?code=...&state=...（页面显示「无法访问此网站」属正常现象，请勿刷新或关闭）。',
      '全选并完整复制浏览器地址栏的整条 URL，粘贴到「2. 回调链接或授权码 (code)」输入框后点击「3. 提交完成上号」。',
      '切勿跨窗口复用或重复提交同一链接；若超时或串号，请点击「取消当前授权」后重新生成授权链接。',
    ],
  },
  {
    category: 'OAuth 授权',
    title: '授权码换取 Token 失败（单次有效或已消费）',
    summary: '授权码只能使用一次且几分钟内有效，失败后需重新生成授权链接。',
    keywords: ['invalid_grant', '授权码过期', '该授权已完成', '换取 token 失败'],
    symptoms: [
      'oauth2 token 请求失败 400: invalid_grant（授权码只能用一次且几分钟内有效）',
      '提示「该授权已完成，请勿重复提交」',
    ],
    reason:
      '同一条回调链接被提交了两次，或授权完成后间隔过久才粘贴提交，亦或粘贴时被聊天软件折行截断。',
    solutions: [
      '点击「取消当前授权」后重新生成一条新的授权链接，旧链接请勿再次使用。',
      '授权完成后建议在 1 分钟内复制完整回调地址并提交；若由他人代为授权，请让对方直接发送纯文本链接。',
    ],
  },
  {
    category: 'OAuth 授权',
    title: '登错账号或授权页面点击了拒绝',
    summary: '使用无痕窗口登录指定账号，并在授权页保持全部权限勾选。',
    keywords: ['access_denied', '不是同一个', '拒绝授权', '重新授权', 'Workspace'],
    symptoms: [
      '提示「授权的账号与要重新授权的账号不是同一个」',
      '用户拒绝授权或授权失败: access_denied',
    ],
    reason:
      '浏览器同时登录了多个 Google 账号导致默认选错，在授权页点了「取消」或取消勾选了权限，或使用了受管理员限制的企业/学校邮箱。',
    solutions: [
      '使用浏览器无痕/隐身窗口打开授权链接，在「选择账号」页面确认是有会员的指定邮箱。',
      '授权过程中保持所有权限勾选，每一步均点击「继续」或「允许」。',
      '非 @gmail.com 的企业/教育 Workspace 账号若被组织管理员禁用第三方授权，请更换个人 Gmail 账号。',
    ],
  },
  {
    category: 'OAuth 授权',
    title: '上游未返回 Refresh Token',
    summary: '账号此前已授权过同一应用，需先在 Google 安全设置移除旧关联再重新授权。',
    keywords: ['未返回 refresh_token', 'connections', '第三方应用', '移除关联'],
    symptoms: [
      '上游没有返回 refresh_token：请到 Google 账号的第三方访问权限中移除该应用后重新授权',
    ],
    reason:
      'Google 通常仅在首次授权时下发长期有效的 refresh_token，若账号此前已授权且未移除关联，再次授权可能不会重复返回。',
    solutions: [
      '账号持有人打开 myaccount.google.com/connections（Google 账号 → 安全性 → 与第三方应用的关联）。',
      '在列表中找到 Antigravity 并点击「删除所有关联」（注意：该账号在其他处依赖旧授权的会话会同步失效）。',
      '删除关联后回到「自助上号」重新生成授权链接并完成一次完整授权。',
    ],
  },

  // 三、凭据与导入
  {
    category: '凭据与导入',
    title: 'Refresh Token 失效、过期或非当前客户端签发',
    summary: 'Token 已作废或属于其他工具签发时换代理无效，需重新获取有效凭据。',
    keywords: [
      'invalid_grant',
      'token_expired',
      'needs_auth',
      'refresh_token',
      'unauthorized_client',
      '401',
    ],
    symptoms: [
      '刷新认证或导入时报错 invalid_grant、token_expired、credentials_invalid',
      '报错 unauthorized_client: Unauthorized，或账号状态变为「认证异常」',
    ],
    reason:
      '账号改密、撤销了第三方授权、Token 被单次消费或挤掉，或者导入了其他工具（非 Antigravity）签发的 RT。',
    solutions: [
      '检查 Refresh Token 是否完整（通常以 1// 开头），确认前后无多余空格或换行符。',
      '若报错为 unauthorized_client，说明该 RT 非 Antigravity 签发，请改用「OAuth 授权」或「设备码授权」重新上号。',
      '已在库中的账号状态变为「认证异常」时，请使用「重新授权」用原账号刷新凭据，并避免在其他平台频繁重复授权。',
    ],
  },
  {
    category: '凭据与导入',
    title: '未识别到可导入账号或批量格式错误',
    summary: '检查粘贴内容是否为有效 Refresh Token 或合法的 JSON / 文本分隔格式。',
    keywords: ['没有识别到', '导入格式', '名称|Token', '名称----Token', 'JSON', 'NDJSON'],
    symptoms: [
      '导入时提示「没有识别到可导入的账号」',
      '批量提交后部分条目失败或名称与 Token 错位',
    ],
    reason:
      '误粘贴了 access_token（ya29. 开头）或普通邮箱密码，或文本分隔符两侧空格/换行不规范，或 JSON 文件缺少 refresh_token 字段。',
    solutions: [
      '在「自助上号」批量导入区，确认格式符合 JSON 数组、NDJSON、名称|Token、名称----Token 或纯 Token（每行一条）。',
      '使用「导入 .json / .jsonl / .txt 文件」时，确保文件内容包含有效凭据而非图片或表格。',
      '先通过「预览 / 检查」确认识别出的账号数量无误后再点击提交。',
    ],
  },
  {
    category: '凭据与导入',
    title: '账号归属冲突、曾被删除或未取到邮箱',
    summary: '涉及跨归属防重复机制与邮箱读取权限，需核对来源或保留邮箱权限重授。',
    keywords: ['已被其他人添加', '其他归属下删除过', '没取到邮箱', '一号多条', '上限'],
    symptoms: [
      '提示「该账号已被其他人添加到池中」或「之前在其他归属下删除过，不能导入」',
      '提示「没取到这个号的邮箱」或「一号多条已到上限」',
    ],
    reason:
      '一账号多卖或团队成员重复录入、跨归属删除防结算错乱限制、授权时取消了查看邮箱权限，或同一账号入库条数已达上限。',
    solutions: [
      '「已被他人添加 / 跨归属删除过」：先确认是否内部团队重复操作；采购账号请找卖家换号，误删或归属争议请联系管理员核对。',
      '「没取到邮箱」：可稍后重试；若持续出现请重新 OAuth 授权，并确保勾选「查看您的电子邮件地址」权限。',
      '「一号多条已到上限」：在账号管理按邮箱检索已有记录，清理不再使用的异常记录后再导入新凭据。',
    ],
  },

  // 四、账号资质与风控
  {
    category: '账号资质与风控',
    title: '免费号受限 / 档位不符 / 无有效订阅权限',
    summary: '账号无生效订阅或档位不符合当前渠道策略要求，需核实会员状态。',
    keywords: ['free-tier', 'g1-pro-tier', '免费号', 'Pro', 'Ultra', '缺 project', '订阅'],
    symptoms: [
      '报错提示「账号为免费档（free-tier），档位不符」或「当前不收 Pro 号」',
      '提示「没有 Antigravity 使用权限」或「账号缺 project」',
    ],
    reason:
      '账号未开通会员、会员到期/扣款失败、刚开通尚未同步、家庭组未继承有效资格，或当前系统策略不支持免费/Pro 档位。',
    solutions: [
      '账号持有人打开 one.google.com 确认登录邮箱无误、订阅档位与「有效」状态正常。',
      '确认账号在官方 Antigravity 客户端内能正常对话；刚开通会员请等待约 10 分钟同步后再试。',
      '若系统当前策略不支持免费号或 Pro 档位，请升级订阅或更换符合要求的账号。',
    ],
  },
  {
    category: '账号资质与风控',
    title: '账号违规封禁 / 要求主人验证 / 整号被拒',
    summary: '封禁账号需本人申诉，触发验证需本人完成身份核验后再刷新状态。',
    keywords: [
      'banned',
      'suspended',
      'Terms of Service',
      'Verify your account',
      'PERMISSION_DENIED',
      '封禁',
      '403',
    ],
    symptoms: [
      '入库后状态直接变为「已封禁」，或报错 violation of Terms of Service',
      '报错 Verify your account to continue. 或 PERMISSION_DENIED',
    ],
    reason:
      '同 IP 登录多号、使用机房或动态 IP、新号刚开会员即高频调用或多次转手，触发目标平台停用封禁或二次身份验证。',
    solutions: [
      '「要求验证（Verify your account）」：让账号持有人在常用设备上登录并打开验证链接完成短信/本机确认，等待 2～3 分钟后再刷新状态，切勿未验证反复重试。',
      '「违规封禁（Terms of Service）」：换代理或重新授权均无效，只能由账号持有人提交官方申诉；申诉未通过请淘汰该号并更换其用过的代理。',
      '日常上号避免使用高风险共享机房 IP，保持一账号一固定静态住宅代理。',
    ],
  },

  // 五、策略与权限
  {
    category: '策略与权限',
    title: '并发或分组权限不足',
    summary: '分组与并发参数需在当前供应商被授予的权限范围内。',
    keywords: ['group', 'concurrency', '分组', '权限'],
    symptoms: [
      '提交时提示目标分组无权写入或并发参数超出供应商限制',
    ],
    reason: '目标分组或并发数超出了当前账号或供应商角色允许管理的边界。',
    solutions: [
      '确认「分组」名称属于当前供应商允许管理的分组范围，多个分组请使用英文逗号分隔。',
      '并发数不确定时可留空使用系统默认值。',
    ],
  },

  // 六、上号后异常
  {
    category: '上号后异常',
    title: '账号标记「缺少模型」或上游环境初始化未完成',
    summary: '「缺少模型」不影响已有可用模型接单；刚入库或换代理时需等待环境就绪。',
    keywords: ['缺少模型', '受限', '缺失', 'proxy_unreachable', 'timeout', '未就绪'],
    symptoms: [
      '账号标记「缺少模型」，鼠标悬停可见具体模型「受限」或「缺失」',
      '入库或切换上游方式后提示 proxy_unreachable、timeout 或环境未就绪',
    ],
    reason:
      '「受限」指模型被上游针对该号单独停用（常见于轻微风控），「缺失」指会员档位未开放或降档；proxy_unreachable 则是代理不可达。',
    solutions: [
      '「缺少模型」：不影响已有正常模型接单；「缺失」请核对 one.google.com 会员是否降档，「受限」建议降低调用频次并检查代理纯净度，系统会定期自动复检。',
      '「proxy_unreachable」：属于代理不可达或欠费，先更换可用代理再重新认证。',
      '若刚入库或刚切换配置出现短暂未就绪/超时，等待 1～2 分钟观察，持续超过 10 分钟可尝试重新认证。',
    ],
  },
  {
    category: '上号后异常',
    title: '直连网络抖动或未列出的其他报错排查顺序',
    summary: '按「代理 → 凭证 → 订阅 → 实测 → 上游」顺序定位卡点，勿在工单泄露明文凭据。',
    keywords: ['网络抖动', '重新检查', '未知报错', '排查顺序'],
    symptoms: [
      '未绑代理直连时偶发「连不上登录接口（超时没有响应）」',
      '遇到以上条目未涵盖的其他报错原文',
    ],
    reason: '服务器直连网络偶发波动，或异常发生在代理、登录凭证、订阅权限、实测出字中的某一环节。',
    solutions: [
      '直连偶发超时请等待 3～5 分钟后重试，或为该账号配置一条稳定的独立静态代理。',
      '按「代理连通性 → Refresh Token 有效性 → 会员档位与地区 → 账号封禁/验证状态」顺序逐项排查。',
      '需要管理员协助时，请提供完整报错原文、账号邮箱与操作时间（切勿发送明文密码或 Refresh Token）。',
    ],
  },
];

// 标准上号操作指引步骤（对齐星枢自助上号页面）
export const ONBOARDING_STEPS: OnboardingStepItem[] = [
  {
    step: '01',
    title: '准备合规账号与独立静态代理',
    summary: '一账号一固定 IP，先备齐代理再上号',
    tips: [
      '账号需具备有效订阅（以当前策略接收档位为准），个人 Gmail 在官方客户端可正常对话使用。',
      '每个账号准备一条独享固定 IP（优先静态住宅代理），勿使用动态轮换 IP、共享机房 IP 或 127.0.0.1 本机代理。',
    ],
  },
  {
    step: '02',
    title: '配置基础参数与代理选项',
    summary: '按需填写备注名、并发与代理',
    tips: [
      '在「自助上号」填写账号备注名和并发数（留空使用默认值）。',
      '代理优先从「代理池 ID」选择已验证的静态代理池，或填写标准格式的「独立代理地址」。',
    ],
  },
  {
    step: '03',
    title: '选择上号方式并完成授权 / 导入',
    summary: '网页能登录优先选 OAuth 授权，批量凭据选批量导入',
    tips: [
      'OAuth 授权：点击生成授权链接 → 用无痕窗口登录目标账号并全部点允许 → 复制完整的 localhost 回调 URL 粘贴提交。',
      '设备码授权：点击「1. 获取设备码」→ 打开验证链接输入设备码完成确认 → 点击「立即检查一次」或等待轮询完成。',
      '批量导入：粘贴 JSON 数组、NDJSON、名称|Token、名称----Token 或纯 Token，或直接导入 .json / .jsonl / .txt 文件。',
    ],
  },
  {
    step: '04',
    title: '核对入库结果与异常排查',
    summary: '关注上号结果明细，异常条目按报错关键字精准处理',
    tips: [
      '提交后在下方「最近一次上号结果」查看每条账号状态与详情；若报错可复制关键字到「报错排查指南」检索。',
      '已入库账号若后续出现「认证异常」，优先在账号管理中使用「重新授权」刷新凭据，无需删除重建。',
    ],
  },
];

// 账号无权使用常见英文原因对照表
export const INELIGIBLE_REASONS: IneligibleReasonItem[] = [
  {
    code: 'UNSUPPORTED_LOCATION',
    meaning: '免费版不对该账号的登记国家/地区开放',
    action: '以账号登记地区为准，确认有效会员订阅或更换支持地区账号（仅换代理通常无效）',
  },
  {
    code: 'VALIDATION_REQUIRED',
    meaning: '账号触发安全验证，需先完成身份核验',
    action: '由账号持有人打开验证链接或在官方客户端完成手机号/本机验证后再刷新状态',
  },
  {
    code: 'RESTRICTED_AGE',
    meaning: '未满 18 岁或尚未完成年龄验证',
    action: '在 Google 账号设置中完成年龄认证后再重新核查',
  },
  {
    code: 'DASHER_USER',
    meaning: '公司或学校 Google Workspace 组织账号受限',
    action: '更换个人 @gmail.com 账号上号',
  },
  {
    code: 'INELIGIBLE_ACCOUNT',
    meaning: '账号不符合平台使用条件',
    action: '该账号无法入池，建议直接换号',
  },
];

// 代理质量评估维度参考
export const PROXY_SCORE_RULES: ProxyScoreRuleItem[] = [
  {
    dimension: '地区出口',
    maxScore: 25,
    detail: '美国满分，其它开放地区 20 分；未开放地区（中国大陆、港澳、俄罗斯等）0 分',
  },
  {
    dimension: '网络带宽',
    maxScore: 20,
    detail: '20 Mbps 以上满分，带宽越低得分越低',
  },
  {
    dimension: 'IP 纯净度',
    maxScore: 40,
    detail: '住宅宽带/移动网络满分；机房 IP、VPN、滥用记录扣分；动态 IP 直接不收',
  },
  {
    dimension: '接口延迟',
    maxScore: 15,
    detail: '访问目标登录接口 800ms 以内满分；超时或连不上登录接口 0 分',
  },
];
