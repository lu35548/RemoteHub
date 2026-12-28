import React from 'react';
import type { Protocol } from '@remotehub/shared';
import { Monitor, Globe, Network, Server } from 'lucide-react';

// 多色官方品牌图标(#81):国际软件=simple-icons path 套官方品牌色;国产(ToDesk/向日葵)=
// 本机官方客户端 exe 内嵌图标(PowerShell ExtractAssociatedIcon 提取,32px PNG base64 内联)。
// SSH/VNC/HTTP/HTTPS/VPN 为开放协议无品牌,保留 lucide 线条图标(currentColor 随主题)。

const TODESK_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAN9SURBVFhHxZdLjFNlFMfP4EKChrhxQVhDwsKdCxZGMW4grgyQ4eVgRgfEERiU4THRxIUbHwsMxIUJcalxYWJcmjFEEpg4oc6LeXT6GkgpUzql82qnd2h/5PS7nWm/e2vahqEnOWna+93z/93znXN6PxHXgLZCodC1srIykM1mF5eWlniWrjE1tmqoVlm3LL7NcZz+XC5HoVBgo0xjq4Zqqebak+fz+X7Hcez1G2aqpZqlTGhKlOp5m5vtLnH3xb6+4aaaqi1aHPbFZ2mLxSKx1VUGVxx+nV9mqVhcu6baohXajHU/nGNHOMH26Tibp+4jYzFkOIr8F0LuTCMB1/V72Qen6Etm1mKodtMAGkxGosiY63djrs8g4zV8KMQ/ufxajKYBEk8KpWAyMYNMziBT6jHz3Rat9ECIPOtb0DTAbZaRZBDJRJHHUSQYQ4L3kFDMK1p2zUwgVBXHF6BQhO9uwFd/Qc8f0PELvHsddl+Fnd/A9q9BjmaRt9PIO2nzuSeNvLGMzEZrZ0G3ZyxWpeULsOt7FQDpAjkJ8jHIJyDdIJ+CfAby/gLSnkQOp5AjKeRgCmmfR1KR2gCjUXaFH1Rp+QJs6gU5A3K+wvW3sl8GOfYIaZ9FDiWNv5dETmWQRBgZr7ENIxE64nNVWr4Acsw8ZVtvDb8IctpBTmSRrmXkw0XkwAJbr2XYl3m4nm4bYDjM1XT1yPEH0PSf9xG2INouGRf1j2DRjS0T9/wBhkIMVLSgmgdg+AHI8ToAKry0RUfWg8qdoP8sCExjD3wPwJWb7hZoDfSAnHOL7vPaUKYozf1Zimbi2eI+LajmAfh7Gl68DC/1uU922qRXPgA54V8bcha29Jn7b2TzZkDZADqmx6tbUM0D8H/204DbjpXi6t3w1o9mzbfp+VKxeQBGo7wWSdghGwPYe90HQLN0Enr/NGv2x1OldvMAjEToTFS3oFpDAK98aWrDU4Cd8NuQu0b/FbUGRiv/oLQDwlx7vGCHbAxAhbQoPQAdEEmZNbdyDh3xNG/OzPJqMG4gAiHk30km8qt2yAYBDptu8ABUtGCjVjdAdM48qd2KpRY8bq+u3+oG+HnQnZA6G9yZUG7Tl7+wV9dvdQNMJeGFCyCnQA65MJqRdnj9B3t1/VYCaPalVAvv91H718as9FLa8tfylh9MWn40a/nhtOKE3JLj+VNFV9SzPOmbSwAAAABJRU5ErkJggg==';
const SUNLOGIN_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAASSSURBVFhHtZfPbxtFFMf3kCvexF7nx0YqF5QzKn8GEmqaBFrSNm3itEnaJC2Upo44JhVSJBCgSkDVCxI3TlSRWhEsEBIHQCglaotARIE2jvPDWdtZ2+ud3e+gmfXau+vZ2InEk95tpc/3+96+NzOSFAgr0t9nRfoXrMjpFJEH1ok8oJnyYMWUh2xTfhOVdpZvwWg/A6P9LIz2t1HuGOZZ6jiHUvQ8itELdjF6wdCjI5oevbiuxy6lDmKjiwfKaF+QVwvrpVNtVuTUkhXpJ1bkNEhkAEQegCkPwpSHYFbBXni5g8EdAR54NUegxy5Cj13CAc9RFJQxUlASS3kl0SaCL1uRfnC43BxuBOEdTeEoKAkUlHHklfHlnHK5LsKK9DPnYjgve6vOR6A3hyMfv4xc/MqSC2c9F5f9/4MjF58gWnyijwlYDHNunpwRwksN8JCyxxx4nqcPDi0+yXJB4n97wHml+rejUKLW3WUYL481Ovf0/IjOHXgnEzCVkqqjJiw7yhXKArt5at64j7Jy3uPcW/qjwCcceOcU9juvrktEHmRz3gBnZXcFuGGv/QPjjTvH7XnduQPHfuc1TTLlQYOXnY+af8kEBbAAQMk3v6B08maocw5ugPucMziyXdcqkikPWaI5Z/0WCXADhkkrHz6AfmLyOM6R5QKmbSlYdu+SOUyAG/aWhvLV+yjEq+AGuNA5g2OvawZSsOzeDdeKADfID09RSnyOYuKLat6DnriH4uyXIuccvtc1ywQ0zrk7aq0IQIVQ68lzSh49puZDT37/lNppjeKgLHTO4Hvd1yGJnLujhrIZ5NUCNqi9sUPJyho1H67Wwd/+Tq2/MhSW7XynG1X4dAN81xFwFmV+pDau1zAB9k6ekh+fUcLBdThZ3aAo+avGBLjOswH4bvcNSMGye9drUAD0MrV+/ZuD6/BVSn76k9r7uu9bN6AbtOa82w/f6X7HFdAIZ4vGFQDTotazF7zPXjhJPaH28yzfDWHBBATL7sJ3et5lAoLw+oZj5bT/3aMktVYD83z0mFp/pCmIFeQ1hCNADN9mAoIHi/dUK49/htLwJygNf8qzeI7lXZCVtXDLgeACQuDbPTeZgLpz4cFSO1L9S4bNOSt/s2A/YRh8u+c9SNUL5KEHSxBe23AnZlH64AFQNEIr4ggQwzM9t2ypGB2p+OGjPuet7Pbcq+/D+PpniH5G1gIhXL2FjDpnSPzqHOJcDA/f7bnXPwL5bcOnglUgBI4tdU6T9Bi/twvgomuUA9/3wZ0NV1syPddRmPkKViZfrwAHN8Cxpd5elw74oyEIP5pz0ZzvvpJE8eMV2FmdhsCRVm9/xwQsNP/hBOf5IXBvz3dfWxDDe5NIq8lFqRAb7au+WI4AFx8sXrgjQOx8i8F750m6N+k81fKxMfZcahHe3PlhcO68dx6bvfPOw4RFLpZoY8+lvHL8nh8yakHnDL68qc7734e52HhbTrmy5LxYjue8BThhzl+oST/cG+y5pMUnF7XOqRS7t7Orc7Zr2mAXyCPA7Yw6V8mocxobtbSaTKXV5MKmWu25J/4DJUNuQct9pEEAAAAASUVORK5CYII=';

export const ProtocolIcon: React.FC<{ protocol: Protocol; className?: string }> = ({ protocol, className = 'w-5 h-5' }) => {
  switch (protocol) {
    case 'RDP':
      // Windows 官方四色四格(RDP=微软远程桌面)
      return (
        <svg viewBox="0 0 24 24" className={className}>
          <path d="M0 3.44L10.66 2V11.38H0V3.44Z" fill="#F25022" />
          <path d="M11.7 1.88L24 0.16V11.38H11.7V1.88Z" fill="#7FBA00" />
          <path d="M0 12.54H10.66V21.33L0 19.9V12.54Z" fill="#00A4EF" />
          <path d="M11.7 12.54H24V23.16L11.7 21.45V12.54Z" fill="#FFB900" />
        </svg>
      );
    case 'SSH':
      // 开放协议,无品牌:终端提示符
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={className}>
          <polyline points="4 17 10 11 4 5"></polyline>
          <line x1="12" y1="19" x2="20" y2="19"></line>
        </svg>
      );
    case 'TODESK':
      // 官方客户端图标(蓝青双箭头,白底圆角)
      return <img src={TODESK_PNG} alt="" className={`${className} rounded-full bg-white/90 ring-1 ring-white/20`} draggable={false} />;
    case 'SUNLOGIN':
      // 官方客户端图标(粉红渐变圆)
      return <img src={SUNLOGIN_PNG} alt="" className={`${className} rounded-full bg-white/90 ring-1 ring-white/20`} draggable={false} />;
    case 'TEAMVIEWER':
      // simple-icons path + 官方品牌蓝
      return (
        <svg viewBox="0 0 24 24" fill="#0E8EE9" className={className}>
          <path d="m20.17 11.998-6.225-3.401.685 2.144H9.37l.684-2.145L3.829 12l6.225 3.404-.683-2.147h5.26l-.686 2.147zM20.448 0H3.553A3.553 3.553 0 0 0 .001 3.552v16.895A3.553 3.553 0 0 0 3.553 24h16.895A3.553 3.553 0 0 0 24 20.447V3.552A3.553 3.553 0 0 0 20.448 0zM12 21.646c-5.328 0-9.648-4.32-9.648-9.648 0-5.329 4.32-9.646 9.648-9.646S21.65 6.672 21.65 12s-4.32 9.648-9.649 9.648z" />
        </svg>
      );
    case 'ANYDESK':
      // simple-icons path + 官方品牌红
      return (
        <svg viewBox="0 0 24 24" fill="#EF4444" className={className}>
          <path d="M8.322 3.677L0 12l8.322 8.323L16.645 12zm7.371.01l-1.849 1.85 6.49 6.456-6.49 6.49 1.85 1.817L24 11.993Z" />
        </svg>
      );
    case 'RUSTDESK':
      // simple-icons path + 官方品牌蓝
      return (
        <svg viewBox="0 0 24 24" fill="#0A61AF" className={className}>
          <path d="m20.6081 5.6014-1.9708 1.9588c-.347.3111-.515.8114-.3203 1.2342 1.3127 2.7471.8142 6.0223-1.3403 8.175-2.1554 2.1516-5.4343 2.6492-8.1842 1.3375-.4052-.1819-.8806-.0277-1.1926.288l-2.0031 2.0003a1.0652 1.0652 0 0 0 .192 1.6708 12.0048 12.0048 0 0 0 14.6864-1.765A11.9725 11.9725 0 0 0 22.2808 5.836a1.0652 1.0652 0 0 0-1.6727-.2345zM3.5614 3.4737A11.9716 11.9716 0 0 0 1.6967 18.137a1.0652 1.0652 0 0 0 1.6727.2345L5.33 16.4238c.3554-.3102.528-.816.3314-1.2444-1.3136-2.747-.816-6.0222 1.3394-8.1749C9.1553 4.852 12.4351 4.3543 15.185 5.666c.4006.1791.8695.0305 1.1824-.2769l2.0142-2.0123a1.0634 1.0634 0 0 0-.192-1.6708A12.0085 12.0085 0 0 0 3.519 3.5272z" />
        </svg>
      );
    case 'VNC':
      return <Monitor className={className} />;
    case 'HTTPS':
      return <div className="relative flex items-center justify-center"><Globe className={className} /><div className="absolute bottom-0 right-0 w-2 h-2 bg-emerald-500 rounded-full ring-1 ring-slate-900"></div></div>;
    case 'HTTP':
      return <Globe className={className} />;
    case 'VPN':
      return <Network className={className} />;
    default:
      return <Server className={className} />;
  }
};
