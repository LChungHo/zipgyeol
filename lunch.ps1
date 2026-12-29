$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding

$menus = @(
    '김치찌개'
    '된장찌개'
    '비빔밥'
    '제육볶음'
    '돈가스'
    '칼국수'
    '쌀국수'
    '짜장면'
    '카레라이스'
    '샌드위치'
)

Write-Output ''
Write-Output '=== 오늘의 점심 메뉴 ==='
Write-Output ''
Write-Output '후보 목록'
for ($i = 0; $i -lt $menus.Count; $i++) {
    Write-Output ('{0,2}. {1}' -f ($i + 1), $menus[$i])
}

$recommended = Get-Random -InputObject $menus
Write-Output ''
Write-Output ('오늘의 추천: {0}' -f $recommended)
Write-Output '맛있는 점심 드세요!'
Write-Output ''
