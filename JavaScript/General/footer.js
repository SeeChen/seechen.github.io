/* 
    File: footer.js (https://github.com/SeeChen/seechen.github.io/blob/main/JavaScript/General/footer.js).
    Part of [seechen.github.io] (https://github.com/SeeChen/seechen.github.io).

    Copyright (C) 2024 LEE SEE CHEN.

    This file is licensed under the MIT + No Capture License (MITNC-1.1).
    SPDX-License-Identifier: LicenseRef-MITNC-1.1
    Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE
*/


export const SeeChen_Footer = {

    init: async () => {

        await SeeChen_Footer.render();
    },

    render: async () => {

        var footerLayout = await window.myTools.getJson("/Layout/Webpages/General/Footer.json");

        document.querySelector("#box_footerArea").appendChild(
            window.vDom.Render(
                window.vDom.Create(footerLayout)
            )
        );
    },

    clearUp: () => {

        // Never
    }
}