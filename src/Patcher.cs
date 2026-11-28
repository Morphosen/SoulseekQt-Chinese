using System;
using System.IO;
using System.IO.Compression;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Diagnostics;
using System.Windows.Forms;
using System.Security.Principal;
using System.Runtime.InteropServices;
using System.Text;
using System.Collections.Generic;

namespace SoulseekChinesePatcher
{
    public enum PatchStatus
    {
        OfficialEnglishReady,
        AlreadyPatched,
        UnsupportedVersion,
        FileNotFound,
        CorruptedFile
    }

    public enum AutoAction
    {
        None,
        Patch,
        Restore
    }

    public struct PatchOffsets
    {
        public int JumpZOffset;
        public int JumpNzOffset;
        public int SpanishSlotOffset;
        public int SpanishSlotSize;
        public bool IsDynamic;
        public string DiagnosticSummary;
    }

    public static class PatcherEngine
    {
        // Fallback default offsets for official Windows 64-bit client (version 2024.x / 2025.x)
        public const int DefaultSpanishSlotOffset = 0x273f24;
        public const int DefaultSpanishSlotSize = 22312;
        public const int UncompressedQmLength = 67755;
        public const int DefaultJumpZOffset = 0xc3e;
        public const int DefaultJumpNzOffset = 0xc8b;
        public const int MinValidExeSize = 0x279650; // At least covers Spanish and Estonian slots

        // Chinese QM payload: 18658 bytes compressed with Deflate (uncompressed: 67755 bytes)
        // Replaces the Spanish RCC slot in-place.
        public static readonly string ChineseQmBase64 =
            "eNrtPQl8E1X6X9u0TdP0oEBBRBnrQWXpgXgWBEsBQSFtk0KtBcokeUnGpjMhM2kpyI0HViyIIJ67Xojr" +
            "say6Xrveup6orMd6X4i7nigi7nps//u9N5OZSSZtdV3X/S8/fj9ek7zve/f3vved4+/yD31y9+Ubtx8y" +
            "/P75V937xiSAAaUA0ARwaxorH5rJyke+AMisBfikDCCzGcAxgpWBraxcUAWQeQnA1dcAnHwtQOB5gGmj" +
            "Ae6+HeCUFQCvHwDg8gHcHmHlveNZubsLoH4DwFsyQOOHAFs+B2h5GODTKrC5LgC4YRrY1q4BgAVgu3I1" +
            "wMLZYNt6FUBeFth+bwNY4QTbc4cD/OFyVj4+i5VvPMfK974B20trARwuVuYeoJZTWOnMZ2X+baxccDkr" +
            "b6li5a0cK2+frpZPsPKOv7DyD5+y8pGzWfn4y6zcns3Kt1S4XStY+fFDrPy0B2wv/w7g3sFge+sFgOCn" +
            "kHnMToD8tyBz9nUAu7+CzM2PAly0h5VfHQeZlzcAZM6HzKsyAR74mJVPzmblu4Ws3LUVMp94CKDgTlbe" +
            "fjUrH5zCyp03sPKzc8Dpnw9w5wAoFC8AGDQVhjz5JUDHeXDgiHyA6BAYhfMst8LoybsABhRB+WVfAGy+" +
            "HMa8eiHAxwPhmI01AO9/BKf8YiXAotNY+fBFrNz3KpwSWQowYBPMTH8Y4PZDWPnp8+CZ+w+ABR+zcs3f" +
            "wXPeZoBbm2H2+RsBbu2GxpEbAd6ph6ZADcBFj8OcyzcAbClk5d210DrUA7BxLUiDPQDBJRA9dxfAqivg" +
            "/JwpANtb4QK3DBCshk1/eg/giWfgyhs9AJdugas+/hRgyRHw69/g+G6B37zvArhpEDzRMhngPgGeuOU2" +
            "gC/eh1e48wAu/Au8ds9AgCCwsnMlvPntfQDdn8P7kycC3LkC/vK1DSDnKlYu5ODbk1YDRBalQc2lAA/E" +
            "0hyHXAmw9Y9pRU+/AfD7a1n5+tNpo2+9GeD3Lax8fXXahA8UgAcmpFWfNg3g3F+meR75ZzsFO9NOqyoH" +
            "uLs4jT/2QoDN89KCz98NsPGAtPDpVwNsPyotfPWtAJt3poWvjwJc/XRa59kXAHziTlt51wiAPa1pFxz5" +
            "FsBfNqdd3zUWIDSClXu2pm1dPALg4klp92flA/z6b2kvz1UAlNa0N7b4AC77MO3DvGUAbx+e9tHZNQB7" +
            "b0v75LxtAB9dlZ7/3W0Ad41KH3DaeoDVz6dz17QAOOR07mUXgH11esWwGoCFS9LHbN8A8BmXflzhToDf" +
            "LE+ffMMOgBX/SJ9x4j8APnkifcU2GaC4O/28lYMB2genb9j7PMDv/8rKNwamX3HttwCPXcnKp19g5Xtn" +
            "p9/3zm0Ar3yU/sSBNoDBT6U/130nwLaX0l/mJwMApL/e3Q1w80PpO9MfARhQl77rlvsBbtmX/v4Z/9wv" +
            "g6ekfxBbBbDw4QwYfAHAo6dnZF7TALB+YMbQb24HOOuwjAO32AHu92cMf2gIwGu/yzgsJgM8OjxjTPtN" +
            "AE9HMk54dCzAhl0Z9c+nA2Rfn9E47i2A7b/KaNx7HMDO6Rmnn/YwwDmHZnj5DICH8jPCu44EeOjbDCU6" +
            "EeD8azO6A2cAPLUo48ojJgNcsSrjl4c+DLBzQMb9WH6amfHUndcDXDM/45ntr/yzXxsyXl84AWDx6Iw3" +
            "X3ob4C9lGe/eMx/gwzcy3n1zL8Al7owPR9QAXHJJxr5QC8Bbb9oyn7wN4KZZtgFXXAdw75u2A1uKAN48" +
            "xjbiaQ/AtqG2w3byAPlDbceP3gOwr8g27lQXQNe9thPvnAywJtd2yqcDAX5fysrXT7GdevaHANdNtM1Y" +
            "sg1gr2Sb+c1JAHt22s5Yvx3gvi22BU+eApA52rZk7bUA551tO7fhdoBX6mybcgcC7H7QdvEdtwI8cpdt" +
            "8/Q/AGR+xsockZWFY1m54AHbZv/tAPdvtV0ibgRoV2yXLz4a4JXltitXvwiQVcrK3Cts10596J906o+s" +
            "fH+B7aba2wFem2j7zapGgN8Ws/LJM1n50dus/CrLdlf1JwC3vW+7z4Hrmmv743W3AsSutz3Vlg/wzgDb" +
            "039OB7jpBtuzd60CWLnd9tKohwD+8DArH7+FlW8dyMpds20vn3gBwJDf2T4IywC7R9s+qnAAnHO2bXdl" +
            "OcCN3bbPxj0DsP61TNs0L8A5d2U6l28AKHo984CblgH8bkomd1oNwNKuzPrZUwAuODgz9MTtAG/vzGxb" +
            "9y7A3hGZi2+8F+C2MzLP3DAIIHRt5nkHVADcfGpm11O3A7xzS+b5Ux8FGJrFyuB9meffdAzArQ9mrv3D" +
            "wwCXtWeu3bUK4OFTMi+sngVw1YGZm+Y/AHD/h5mb028B2P5M5qUf7gB4eVnmZeduBtjoZ+Wte1n5wODM" +
            "K9cqAJ/NzrzhhGsBzvp75q+7HgZ4tyrzwQl3ATw4MPPFt2WAB27KfDvtNoDzDs/ctektgEuGZn6w4QWA" +
            "N77O/OisKwDefCzzyxGzAO7qyPyyewbAXVsy/77mdIDrrs7K9N8McOMHWc7XlwA4H8oqsq0G2Pli1gFH" +
            "DgR4dVXWwRNLAe6NZI2JugBsG7NOLs0EePW1rBnByQAdDVmzd5wFsC2YNe/M0wDu+yzLt/ZmgE0vZi3O" +
            "ygBYtytrzQstAMqzWRd9Xg9QkJu1acAvAe58IOuKezMALr4l6zd/uQhgzeKsO/IuAli8KevxX10N8HRJ" +
            "1lNbJwNs+X3WS7ZlADe9lvVa0XUAZ3dmvXPbrQBX7czaNeYRgN+emvX+ysMA7l6U1bMmCpBxTHZ+ZgHA" +
            "RTXZXOZ7AOvkbO4ftwMsfjv7UKTrW1ZkH3FjN8DHu7OrXWcB7CnLnl6VAbDl+OzAL/4BYMvIPuP+4wCu" +
            "yc6OrLoSwObKjvxBAXjqleyFn90CcNYV2Z31jQDn1GafOft5gL86WPnp+uxVgz4BcC7NPvfTowHyNmZv" +
            "unQvwCuHZG8pVQA6hmVvuWcRwKrPs298dCnAa23Z91yL5+DI7HveqwH45ILsxwdOBPjdn7KfLXoeYNkN" +
            "2c8efBHA0gOzd3xSBFDYlv381jaAPxzIyjemZ/+54CyATeuyP1hZAzDktOwP/QMBhgzM7pmyCmDgtfb0" +
            "MbsAYKL9F/cuA1COsVdsGwTw6jH2sY9NALjiAfvxo68G+GKk/fi9XwDIL9qr1n4AsOgT+6Q1MwCevsZe" +
            "c/EIAMcu+/T5twKs3WiffskLALmt9lPx8xdb7bOX/g4gY5m96eKBAL/azcp337W3RI8G+HKGPVh2NcDb" +
            "v7RvOWoYwIZD7b/e+R5AtM5+28y3AEIt9vsWNQDYx9of9eQB3Dnd/tiSPQDv2+w7bjgKYN1x9lffeQHg" +
            "y3T7rq8zAGIz7N9VywB3v8rKxzJZ+V6TvSe8C+CV3+YU+g4CuODRnAFN9QArz8wZuHsgQPsVOUcPnwfw" +
            "ZG7OcVcpAIWP5Rz30mSAO3fneD59BmDriJzGKZ8CDD0xZ96a5wHeWZ4jDK0CePLBnI4T7wHI3ptz9n0D" +
            "AS5Yk7PuuPsAVss5Wy4aCHDP5Jwb/34fQHZBzj3+hwFuWpFz7wtYrz7niZovAaJLWXndzpxn35wHcMMb" +
            "Oc/f/3eAh25l5WNjcv787RSAgVNzXj77TYD8mTnftK0GeOtXOd+dUA1w5kjHoZdVA8DHjtJptwMsme8o" +
            "f88D8OUOx5gXFwEsr3Ycc9AnAPcd5DgxfyPApsMdEzZ/CVB0mWPiiDcAnFNZecfZjpPmrQL4zTOOaYe+" +
            "CfBEumN6Qwwg/VVH3d0egGUeR4s7BpC53sF/czTA0nsdZLoNQD7eQU59D+DMbx1k+60AGTtYqfyKlZ/O" +
            "dyzdMhmg+EVHN8LJlzmuP/YhgOVLWPlY0HHTLasBLrzasW3mboBbznDcNu1ugGu2Oe4/rRFgwRmO+x98" +
            "HqCzxvHcL24DGPilY8eIKQCbGh097rkAD16ZC+tWAawYm1s4dCNAuj236Hw3wOU1uQdO2gBw/6jcI286" +
            "AGCFkjsW1/nz93OPX4r39Izc8b/PB/jtg7l1p98KcO6YXM8LewHyXszllxwD8NvluULRoQD3ZOe23rwB" +
            "4NK/5K686yKA31Tmrk77DuC2X+euPqADYNHy3A2F5QB5ZbnXvO4EKJqbu6V2HsD1x+Xes24wwOcbc589" +
            "7DGAd17P/bPzFYBdz+a+8qAP4Kni3HdOiQF8Xpz79WWXAHw0x2m7dArAoLWsfL/KmfPBOoDAGax85FRW" +
            "Pr6YlbtKnMXP2wDu+rPzgINfALj6EOfB9zcAbB7lHPHuLQChj5ylyG8V1zl/saUA4KMDndX13wHccadz" +
            "0q8nAET3OCff1QJwXQErP7vVOeX8owGui7LyQZGVn73nbJl2McCXG53zb1gNcPbHTtl5LUDWfFZ2vO2U" +
            "G3cC7DzTuX7bBoBih/PS10sAChaz8r0DnJef/AzAX2c5n0w/C2BlrfO5L58BuPIe56tVowA6P3LumvgY" +
            "QNZvnB9VXwSwaJvzsyGLANrfcu7bmQGw9FPn18NxfN48+/VI/0/Kc9wuAvw6ksetPBRg0RF5x98wBGDl" +
            "13kN6dcA3P63vMbCDQAbpDz/w3sAHpLyQjddA5D7XN4Ztf/cJ2mX5i06DM/lq3mLs/cApNXnLd5xKMC7" +
            "gbwl45YA/GEOK99Ym3fea7sAHh+Qd96HtwOc/du8y7fNA7h8a94dxUsB7H/Ju+OYFwCumpf3yOPjAVZP" +
            "yXt1jwMgneS9dqIMUHBS3icPnA5QlJu3d6wLoLsiP/MxH8ClQn7xjEMBOjPyRzxUBPD2Gfkl90QB9m3K" +
            "P+zbQoAzl+aPfu0ZgPNeyy8PXAswODt/YunzAPdem+8Z/jzAax/m+xplgA3X55MJvwbIeSdfXHUPwFJ3" +
            "fmTJWQBrfpd/duNjAJ1/YOUdp+VvvKAG4N2r8zc9/CuAbVfn3zX1E4A3o/kPHKgAbHwt//Vbbgf43JO/" +
            "+4ABAFccnf9592sAy+/M//KwBwHgyvxva14BuLYlv2dZOYDtzYKMpgaA97cV2L9LB3j44YJBf3wOYPB5" +
            "BQfJkwFuubmgZPxGgPPcBSWPXwnwcX3BMZ+5AC51FEy4ag/AJS8UzFg6CuCitQWnf7MXYMkVBeG33ABf" +
            "+AvEzz0AS94tWBU6DCCyo+Cci64BuOqKgouOehRg7eMFG7kMgHs2sPKRtIIr7rsHYFVZwd33XQXw8lsF" +
            "D3tDAA++WPB0ehnAY8+x8r27C3aF9gLsbiz4YD3O86kCwFfeDADIdwu1TcDB4TAGuKYj7fgYyQIA5+Fj" +
            "uMl8p8zNIAElGwAKq32KIIkeojRIUngSH01DcFtj6dL740A51e28EOa9YdILROfvWyAOYavu4DtTVx66" +
            "dp77BuDAAxLEIAwyECDQ2pMWRzDAE4tEpKjCeaRYWCak9ZDU2A7mR5xfMn9rnzhLGkK82Mp1SjEuIEU5" +
            "mbUgiMH+NJLf9o37V/ULXDeSc1z7mk7QO1rt93OeEB8lfm6qFPaTKOIYXO33sy/Zd5MFPiwFKaLhTUs8" +
            "T7mHnBuKlXqPazzZs7vr/o2ftvoT0JYyOI73+YgsC94w4RSJ48NhLiaTKBcWZIX+JffRWrH3pGCO656U" +
            "7Rxk2Q5pJ9FOSSR9DcWX3XwpHU7W0kfMDfQMizdRYdmEHCE+ISD4DOMJRqVYRK7qo9FB+ojWPJhyPILM" +
            "tQvfdzxF63K8HzCEUApHwFTQD06+h4SJT+GO6NciU0xrVuB+aV+d0MViFZPaU0Vi26cPjHbcf7hl4njs" +
            "uPNmyawvedV+P/5tXHqsPXcPwrkrtU1XmR6HH4j1Od7vJ37sBC5BeQpUhQxVYymicJUZkAxmSMJRwvs7" +
            "OUHsFU0+omnIc+U1n9ZYakByAEUi8m2E80tE5kRJ4cjCvvqDiJZ/56patMiAariOqi0mKxSVl3CkLaJ0" +
            "psJmZ9gMW9YRx1KVAiZr7h7PjnU6bbF5iEjpaVG1v00QZxJZ5oPEAJBEmKAeFOAWX6VkNZzWdu58KY5q" +
            "qEaN6hWOIuNUbL2ht3leajs3jiKrhhd9JIwAB9SEeDFIZgiyQkRBDNZJUcUIF9hLTjDA0cr9gHMiXPuO" +
            "htGLdnt26ruBAXFxKA7B+oGuSEOFaFvOio0g0+JIORWpIiXg5eqI6BfEYD/wH6bhb1+NLczJaixdv72h" +
            "ovlq73GLdjfkY3uGTTSVIZOxSSVE6J5mzdIrqUMIhzmFbyUcCQTwJPMBBQ8B5wsLRFS4KJEVPso2b1/T" +
            "SN4m09pXY888X+knc7rYzocFPxulK9bmZYe8D2R2sg0RGfZxjot00D5X9acvrBfBUaYtMcTQB84lKepq" +
            "+PuBcJCGsO501ze1sxCtYZIPoYhFhjjEy+pRJSLnYy30Z/5GsSZaHt28uLEUOGR23JXAwbFwDBwDY+EY" +
            "4FZlzN5bf5ah4Qpjw5RIeAlSLlzpKN1pUoAbg2t/7DHHjD2mP91IefoGMbg6XpY7pKjfuFi1n5ITmv+4" +
            "UCchBeo+1yr3AU+2IbRhsfNwsbWaVb1D2xaKzZfGIdNrW/uovvwUAw9pmypF2xDAXhPiFfxAKw1DnGtW" +
            "iJmb/K1+sqvlz+2r689qvrthSM+IOOjx1VFCGTA5pv7RwYsKvaKjvEzoGvgkUSGiIuMyKCFB5sJScCI2" +
            "l4vNzZCC8RYd2FbXtpZZhhYcNWHCR1PD2HEoCJM8nKS6KYadg/VkHSNSb7wYdSZbpc+UXllApCS6g2qk" +
            "sBRl/IEgicblRoZi8+Uro/pyq2wEBZF7h3bM3dN8vrfQldu9JHk4g2uktkiYKGSy1CGGJd5vGJr7wHlf" +
            "eydu3BuHyq2JEl4hnFuSKHAh+4wfjaQE4TofbP6jCXagChuJCu1YRnvFkY84oKL7tXpiwjKA1a6YIiLR" +
            "7b0fNhLxifqIJ/MKj5Ud+IeRj2X3AFaeu8db6P5ld7hu64ovkG8z0I3SGkbe/bzCc3KMcrOBWDjcyflj" +
            "bRHGRAWEMKEEo2CywAdFSVYEnz6dTmwBcTeNWXt4HG8h9oabHGuLcFN5IcxIa+/w2Ed9WnV4D/aK+HtB" +
            "YUdw06zkUEhtaiyBOATS54jNDNnn2REbsfGArt2GOSqZEo1KUToheF36DDPW5+zYup4kNydvT+u6SF/0" +
            "ujOkoJx6yIEJnVXmIXtCUkfvQ3bM3bP2rQtGmRjuvIYo72sljOlO3Z7jzMWNXc3frhw1W6cI+Q2dEcK5" +
            "+HYhyCtSNPW4TA3aNO7esm7h3D04svrQur8m7NTC6nCYTrbMySGpQ6RzfqB2vKfiD9PFpBdGykusT8gi" +
            "JCzsleMqY+8dnZvVgDkKjRet/oLqE7MDMa/LcZVt7tQJQBwjI3Vst/eJKgu71ZCnP5+wIrL4/evIphHu" +
            "IXP3BFbWzdHJfH2MxAgX4WNyP/vAtfoaS1fd6XnJPFl4eUA5/ovjPtxNFsSITKUT9HEsBdQVFUQuQPGW" +
            "l/dvXQtr32g+zV3ZXJf0Mi/y8O3sMR7zMpxV/dsp9aF1OfqNq15E1eH+7Zas+pArzwCfq8K71Ad6nwiG" +
            "4YZoLPUPX1Ky9Png5a4ylAQkbDt1b3CzVSGAIHIewkd9Ic5N5FhYkfvVUnHXLjyQ7aupzCG3ewneosTQ" +
            "Ch40v3ZtcoGo1MbkGT71Ss2m9FmtMJOIsdoIXs0yOzaeWa5R2GsLzEOwS3HUcXxyrwgL1W2VjO4AVdjw" +
            "PRHmrxvWscs7oMWTsDsHuCRFCHRybYTrCBFR3Ykp0di9nhYwLU9ObYSIlCL03j4Cek9qLE0QoeQy8Dgd" +
            "Sd0yHlgT25Nfh8c1PhG9N4/QuNnaV5twFJhx9D6HjvXbyTbcq4aDV+AmZdGYtiWruN7H0PnNJr+5fTdp" +
            "k9r7OwgEtxhEYQKS3kdhn+9tykvshBxr628nENy6EyYkfXRi/fauF82r6SZKtLOffUBoq9U04+i9C4N8" +
            "F7LFYPTGK8yZZbhThk9Z6AvHUKAWv6OmLFSIKCM84h2qVdC/NrK8ZNtpV2IDCWiL8WUXRx0H7RuhDdde" +
            "v9LZivcJNjodxsMhMBlqoQYaoAnqYApwMA0aYCbMAA7qYBZMghkwHWqAgxIogwqogEYYCzX0r8nQAJNN" +
            "EEdDOVTS36aAC0ooVAgUUCACVfT7DvqvHDpgLJSDBFEIQgU0gBsqwA1ToAbKKEQbhOFoiksGBaIggA8U" +
            "KAc/KOCHEpgADhgfrzmB/k2ABz/9uw0IKMADByLw9NOJUAILVDwIRWAhKLSHPpBApN/g/1hvDP2+gmLC" +
            "1jshDAQ4+ldExaVhqAAfyCCrPYrAaOAgDAJwsBg46IAQCLRuGcgQAR58QKAKOIhAlH7bAVHgIQLjgIMl" +
            "dEwVhjYn0M/GkXlBAj90AmeodSLtb0AdRxkE6JgFCEMnVMFIKIcZEAMfCOCnc3IybVMEPx3VLJgOI2n7" +
            "OgYZBFhEezoGxkIElITfO4CAAEE6k1V0nSqTMGi9qwKRrnMb8BCGcfG1i1iMAevgjhBAhDJQQKL7phIi" +
            "sJDiN/+Oc6HQWm291ELsAdrPVDWihrHodcpgAR2JF8IggQ9aoYzW96s7pUods7YTkn9lmErUfRShc97b" +
            "uhln/Sh11hE6UaLMITvU/Zj43uwQqfCl1S6LlS5aFBrvztp0Uftq/L5re2W658Ngjiez4RfI0rDvVFJW" +
            "zC5Z78zaYfiuqEyv7Wpa2TNM3Xmsl2zfRVKulDY3ETqPPATVXRyiq8ZOSRUQaKOj6LSY8/8fa9uf1cMz" +
            "G43Tk95mdf/+t57BMKWbrRCGGIUmdD41us3TdvG7/Tt4/w7+We7gOVmuR6l0ioomvMX6U6chr/MzV1mD" +
            "k+xDWg0cHAELIEZnZZzlvjf+zjWcnwCRfCZM9dkNUJm+/6TsPyk/z5Pi2lX/rOcr4KAUyuBI4Fqg6ej2" +
            "1V3bXVX4XtrcuZ9b2b+D/59wK1x8TkL0s0xnhuzf2ft39s+Vi0EajByLt7j905ZZrjILnsVqR+/nQfbv" +
            "8/+ifd7qbyrucaJkxbXLlXvpy0uvnzNv/kiUofiyXe/t5z3279yf5c5NLZ89VpXPIv422raXSqVxJyoW" +
            "HMe/wv1U/WjYUkmTBcpFhakkn7ZJIs2NP+YYeuxBqHVd/MXm9a0vRDvlc3pyvteJ3783/7W9GaCaCxLH" +
            "s393Ju3OOQVUejRyTkGP0zOrdiZwMBMm7d+n/7F9KlK4MO1PdP+OTdyxTNYZhDkDqEVhZP9O/Yl2qgAy" +
            "tFOu6kddTybNdm+dn8ZuSOBgNkwCN3B4a+5f3Z9wdX3/rtWd/XXzpfHVrfnBq7v//bP//fOTvdzxzd6+" +
            "evHy+kssXun/bp7gRz6HwLl2BnroCiS92HqcP/noAiD/G0eXwPP/R8YnQOAnGqGJW9wvCd1PT3+u9HTp" +
            "tw32zqraru8p89w/m/+qZlDn7Dj1ZqmCsXAUVNLPSIsRt/YJKVcVHN/LGlXE7UY1i1LVblYzGi7JGn/I" +
            "5Nqahqa6Kdy0hpkzuLpZk2ZMr+FKyioqGsfWVFRMbpjMfji6vLKiYoqrhCsJKUqkqqKio6OjvGNsuRQN" +
            "VjS4K9xTaspCSlv46MoKWYkKPqXcr/hLJjjG45cTxocI758wvo0oPHW7P7FkQVTwhRSyUCnRHEJPLBlT" +
            "wlVMGC8rnRjVoTNCTizBChU+WS6Z4IiM5sICt5jrCAkKKZMjvI9UcZEoKeuI8pFx3BLH+AoKOWF8BWvM" +
            "K/k7OfrViSVcQBKVsgDfJoQ7q0bO9HCeEAmHucnhIHfUyHHsV1lYRKrGjI0o6ucOIgRDStXRlZVaBcRV" +
            "JUrRNj48DocWiaNv46NBQSxTpEhVZWThOO2zV1IUqc30VZgEFNMXUdoK/aZsgVLmDUu+1jJB9BNRqaoc" +
            "x+EMxD9GFo4rmTBejvCieWCs60dFlHElE5jfJDr4oi+R6uEeEML4rVdaiO5AkhjupJ5j6CbiFUSe2r9T" +
            "FyTqciFzvOhX3ZGUEK/QFeKpC7UkE4a7nJsqRTmykEc/E45go4IYrBpfgb2bML4iYpwfHFiEj/LBKB8J" +
            "leHSVtGIDeN+wolLnqnx3ijuN3NXf05LGeZ9reGYrFCHI7oCJLp/gn/ECbY6HzT6g35CDKeACEpIXwrO" +
            "Kykh44ngSn2SKAt+ehAYVjUCTIh0cnyUOqnxMtdBwuHyI/ev44+4jnVREhAWcjxdCK5DUEIcz/l5OYTU" +
            "rg0jedB4BAaXWU6b/94Qm+6BYysrx5VM8EviSKU/sCUTDFST7ZD9xPHfTRw57EmIRGWpjeyf7B9xshuR" +
            "KFJ6iJtZxvBL7DDxsko/o7KicQOjObLQRyIKjcJmoJ8h9EY+YkFMUsbpy8Q+q/FZBDW0kxTVv1CJKH5f" +
            "vn9Nf8Q1nS5icDABeb/RONcyYUHb+DCnSK1ElNlVqF6NbB29vEz8nCRyPhKltI1XlKjgjSlE3k/dfrzF" +
            "sbh42gTRKyhRXiH9u32q+n/BsXeNoPBhwTeuZAKLnNTPO66UEgU+5hckdYuot2+bIAptsTZO7TQ+Ln6S" +
            "HqXirH7ui0snT1j0c1xdy3XV+vuTLSw3c9J/9dKK7CL7Oa6v+uhnK6xwYcLLyk+0qPGYJ0qItP03rq8g" +
            "t3u/33S381EBY+3GSaOBev53zoDve84AvpMVjAvX/xnYz0b8IB6vtNqHnDjdbnJIiiohXvTLVT/09dvW" +
            "74UWRFkhvP/73Q7/EsMz+gc3FJB/EKQl8eP619kfZXq+D8tg2dl/YcqEwE+5EX7ADbqfjvyYdMQo61c6" +
            "I0zAKVgqGPa/A//tUi5643I6gawae1QlZyAIVWMMH9VTU3X8/nX5twjE+HgsRso/j9RXbCRVo42Mr9vI" +
            "ZCmXQbg1mgnJUE+QxB8R0Sf5iX80UlHLp/XYoypHJzzOOO11hpuBBHlvp0KYYi/eTjzUYCLvf3w8uH6p" +
            "KIll7HAT/5Fmdn2/OO7H3FGzZKSqOpM2mlFYjeoisUVkgo/K5yjRlUTC8V6pneynuT8VzfVGGbENyJTI" +
            "BoTAfythHV+BBhJoLYEGGjTG8lR6zqeRcMQYtI4FnMJgU/PK3TfoMRpZbQ6rp4a2DESeoipmsohXzaj2" +
            "03B/A1jdRtSwGuO1YuhuFt7KEDkaCZvaLQrQGwIGbI7r3V/YuXsQ2pTVQa1K/Fo2h94QpIzbl6r+2vnG" +
            "XBQnCyy3zyD8oy4qtAthEiRGADsCRDuDNXoURKzL6ZV7h3do8Etf0aPJJmDgFKkfnWg6kkQMgQ5ZVH4p" +
            "wPkxSZEiccG+xmKbvz9a4f9ItEIPTAUOXOABDhrUnv+nIhQyz6ggiLTfPnXe0Uqv5H/H7rF9ccssjGXf" +
            "M4yl0PEWY04KFhO+aWXw8vlbW87duIzs27g3OArr9jjnb21fzep6di//bu6ec28885ulb81+kxw7r/3c" +
            "G+vbXS/hr575sdLK9K6v8FJx5ZK721f7ci66pcfpLV43rPsxbvi6nM2dUAZHQBDXFzFzB4WyFy/dHHM5" +
            "sDY3HL9zVXEHMTjEo+FuyGs4H3uJ0WBVG+uIukP7sIXMyPwftIUs90zlXB6ugSxU/hVDSD4sBMUTS3zU" +
            "ELDkP8LVzZCC+KChKRY4f4wlVOM6opIYpEG7ca4rImryE6PlYzk3PUBzlaCBgjhSweQiQeLHZw5quHGW" +
            "0ahBUEbKXERSU5x1SrFoHC3XwctclPg6fdg2fWPxrUTkvJ0cL1JTB1q1nKvD9xXhMB4xNoIcvyDGDZaE" +
            "QIBEMaFCHC+iinc5JmuGZd6Yokgi5yVhqWM0viPbBZ7+MJJNQrU8UqtD3wf0NzXMcdkRQWUcq6bw3nJr" +
            "VnCwmqHIIldMYSIp0HOzaWmNZhm7b0x30wvaoeYzDBWIHk95HD2OjZuuztbk+FxpjVX0syFLjrSX+vYg" +
            "3/6pKR2FfbpC2rgZEk1MlYcfZkhBU1YSU/IKLdFFtin1TKpkDHl0aapN3J9pGjJphRRVnYwuJoRzz9V2" +
            "hRrI3aoNU6oiu3EuLWpnsUXS62uLkKJ+MUtTp+WrZFHxDQktCg4fo9kTYbo62knHTF4QGwXRL3VoOJBr" +
            "ToljQBxHlLLT1lic3W/6rqPJ/2oMyf/sR9RIokh8iiUI5hahIJMNIJlHxLPNJNQvJDe3QLwZI0zuEZMF" +
            "2Ze6pWG+6zx/xri9xhSS7atdjlpOPwVMo8PFIoacBCnyRibid2AGx2DNpjpjVqlqY9pGKyi7L6dt3NqH" +
            "523Ro7JjBs12Qelk9kCWQL2nM0ysXsJyS63fvkxkeWjaV2MypKbiNQ913bdMNOWYGp8yx1SUyERhlJll" +
            "phkpcz7MmcTJRMFUG/JEq8aHr/jQvXXOrBYg29pq1zzOGBia2vFTw7njqmOKVEYWRpCoiaQj3Ml5o1IH" +
            "2kPJmNLRcsYPayxt9SMHNeegrhdbDyGRhnxsrF7e+ImWsc6wFr/AJtp4KuPBtEOCTBV35vR0MktHZ9Xa" +
            "0EWLNu4h+7AFd7bP66rCnK1nHNJSoOc4MregSMFgmHB8B9/JtUl+lu2BE/wsbUMiehvOjk6zJtHRW54A" +
            "rKhNoikvxEAGRPfBSJmljLHCkG/EYJih/EnqlNMsmlWWmxxZwuVPByRDLq0Bk9hlOIn3tWIWUtFyzzoR" +
            "kpzT3GjKw5WrwiKHZAU1CFPpkn3k7fCLmPYrgTIeWsOLmPiO5bwzMAzIU6CZuSBaTuH3zb+YdP76lX4u" +
            "aYXNCdFQnmI5ZKxGXxrcig/nft6+2iQJGUjFMGVcbYdokoUkYinSsUTvmJ9mwlGg4vAovBKTreELdXh8" +
            "gXjHJgiCyrgGoQ1TNbZF+oJPWLRCFV671ayJab8lUElrk5Sijiba0ziKpK2A1dkIDSeB9VGJj9DyLNhD" +
            "DwR3mXZQbk2I+FrptrHsmw1T7umXHE22Z4kZ65n4nByWmC/VILB+UiK9IgaTmE7PEhhTrHjO9uyJAw9i" +
            "wGran2mCrEjRTkv6Hhy1/DtMqdb8bT1h18v6mctEvNaNaSON6d98Uizs15LLmnLBCW1IhFNwF0V6ErXm" +
            "b+u/NqWBO8CInyykmUYD8XxwSUcsMWUd4jMOPRGXNZpiCzTEmDI7Zc47bZyHWKEdFSt1XdAd9nkvnkcT" +
            "SYhUYCWxxBLNjYuPaF/t2rkwbXPMsGGPqcELpo5nmV4xvw5qMaK8KIdRiYV6plmigHouJJZR3qegXspy" +
            "jyJzFceb3Qvrlo/5uCgrZmaI81QYQQyqLLEl04eTZVrDIpqKj01NL4sXBzbl8Rs2OeUkWyLBlDpXvtx1" +
            "rek2yp9MAnwsbEwLmRKwubHWo8u2NcCpkmh9yBDE91xn1cVfGC9cDcyDt6Y1kcG8fudndL2oExlDOjtL" +
            "CI1D1nOM9cEYGzNpufIwc6SW7iyOYvRkdM3hfCwHZTzjmcxywQtiMJyQhiipEYbYtUuVIi1pyEvK7X2Q" +
            "qZH4ba42ZYV1kitvThZ2253lQonqZJCgA0Qqm0NpKcregmpE9xoqEYxQyR9K57iE1o9jrUdiiiEpmSDG" +
            "kxEhQ4DcqZbws7d+5WtZxHzPrb/QmLoqntmoOkzUxMJJW4Uuw7iE3umQeuKuJHrkebr+GwbXvtd3XQs0" +
            "PWXK1aTnVdJWTxI5vxTzhkmZLyz4Wi3pwbLi7vU61zLFL1hv8IaKWGkSS1U8RbRisq0QjEYEuDmWXu/+" +
            "Bd59NDWt3fVo7WXRztbzfBduPACPAQoyevT0dxPVBnCzlIVJOwnHRT+l1M2Q7k/V8cJPvDH2WyQWjUgy" +
            "kY+0vGfcv+peot1hZF/91xsP0KeQpejU9oNPEgNCMBalki5K560QZtEEePfoDMmUdhLtlKx50yK8i8z3" +
            "qKF1drOp90qNqfVUL2Y75sNy/3L5d/rjYspCJcqnIB7nuPbhs8CktiP0RaAmC08EOVjPm0f2YSxjY3Iv" +
            "w94fq6WM5Eg8bRb6MrG8XPSlHTDn2bNmuwYFd3mXam94OkXGN9AhUwWRvYQpw5MwR1rOvKS3XUOFeyvZ" +
            "h0Qak+a1r2bycEPvD5pKnbAkTJ2n8F72lqOZytEx23Iq5x2/5hF8X+uX6clEJFE+bMlGLXrKI6MsYk6B" +
            "6wKMkItxCNlMGnpx+PS2NuIXeIWEO1UhheZ32caHw9QdlhdTbSuSaltNb/v+22q06xnPL6PTgEtOpMSa" +
            "ofe7ukzxpsrVpvQFogsvRYWgIPJhvAjDMiGtqojBciRxhvN8byE2YmAzf6GiN3GYWrZGv4k9sGRMKpGl" +
            "+UEDG8NaFlRxOJMVfe+xORtLg6OCpH01vkh0hmo6c3MNxJRY1PpB272hnoSmJjzMC6eLeJv1/i7PZ6BJ" +
            "L3MHA071MLfBqTBJf56cKoQlagNlzcN8ch6YTkLhDF4MxpBb9TDZkeUbMDbjYi+CGg5AjgZoeeRKN9W5" +
            "j219tnYm3iO+CzeNwAPVvjoITSOb717/LE2AMRMmGYSGR80Q2gSFa+MXUtMu3ZRLCnALMEGtPy4LjKh6" +
            "BquGudQNs9iM+kPI3KAYV9l/j9aGY2ueWa2H4Kut+4XZb7KWMH+ZoaUxqVqS2ZsuylK50pbYV5Zrl3Sn" +
            "588wXeaW2xHv7s4Hl59iesMWoopBS1/uSyH9yEdQfJM3X2sCRrk3zXmeErJo7RGerxqplqN25jLRJNYf" +
            "OIMpnaaL3JSwTDpCxPoc2RHKtFN1hUDSrc60AfqtrukBUiI2vXaYIJ8mLU9xqAclKojJ22Sa/rg0wVfp" +
            "aiFB5lR9ixVSl4a0Mj2Y575qdojtH88vZ7/dMwyF/6g5bixlWuK4XriMCszUuWnIx6Ss+MIwUN6YUUFY" +
            "zrkJe3vRL1CSHCW8LIlV3OFj4no6VWpHJcphCq0JklUbSE2pRi9cqveLdqIiUH9eWo3wFH2E87f6nqu9" +
            "TNOZ4/T9wNEtNY+uIWR4njBheSQSFlCriX2nk//vHubpXXc1DbO6pHCwa1aEJ+FF5nrJ9fG6a9Y/TZ9I" +
            "M1se3bxYExrj5MjbGkvXrMBvXMBegE0nmJQBC2fyYqd+b1HVBxclC2JClDBDVzp4lBZz6G6uhJAqeElA" +
            "iurPQfyKXoTUqpVrpFczwoWFVpY/m8LzcXNdqcNSkWD37FiXhkRFZ0010VYqxcfBkbvrv0F1wKKLPTvJ" +
            "Pgzx7Cl2V6LRhPe09pd16dFMNO1Fi14mNemkTthhyVoAn0/expvElYf5nQ13SZZL4mpTCJxdeTRTmVmS" +
            "mueSDDJGyysQm2BiA52W0fTRgo+xZ1RyYAnLtXjIse5K5CWZposS5H2eHfVfI1ajZkRNSE152ijxEaGd" +
            "UneVVLepYma6ilYtTWv7qu2PeEfQN/jhMKbHyexXvKe6t3a/du4M/C3AzbFBRXfYs6PHCY6ur9xXtTyK" +
            "GdpagExo9WMNw3lrrvUGYrKPRwpCGTpB5g4fM5oTqCnByCjh2ngxRrUsASnawUdxlznoEWNaHK8alATj" +
            "MSHLLijx4DCWd4c2gq735z+aIM4anNyXFGItmnAbb63EtztNuI0XWOq3O9fiwVVCxZ67EjlLsq/lhPqv" +
            "3VlLH2n+e9cboan6O4piQ4YuInN+qgZmK8czzlNQ9byaHXM4hdzXjjTQ/D5RCZHlTkR1x9w9qPjQL3RN" +
            "28Ex7Ye1kLT12SCPsmk8AM3nEyXhEBTVkai2xbjSsCQGj+wTzeLlHZ8koBloQkMNvS3xTO76CgnCvPb1" +
            "2xsqUvP4PU7XLtcz3pPW5VDBWFn3knpiIdb2azQeaQWl3VFCH4WM3Cdw/Lgiav74RLFBnEIy7wJKVkmY" +
            "+FLJwp1dX+EAWGd1IajaHVMnUr82CpEi4JwmCSbz6tSzj3oQS1Z7KNSDAty8i2Kli3LndSOrvvmZ0HgD" +
            "jsH1CsfjtahSKmbXZDkYvHG9rb5nTYKHPDeRfbzIlJFyCrhl4pyq5r+ZdvFAN1VUe5Ccq68La4kkQuPF" +
            "4MrH8+Ye0nxvEq7DGS4GpUr/wrE2sW/sxQvFrmuxBaOm3XC1DmaY+6FAL2LcsOU6OdzIEadcpCwGqjOz" +
            "WN1aM1X7RvNpupTPw7db3mPFqP3Gqrrmo2dY67O6vA8Btd3O9Cco6rJsER8v+t3pSfkCKV7xYfOlrumm" +
            "nWZ8qB7goQeFqzbstdTy+0HrcrwfGHGZ5PhDLHClEunbEZNJ9pSrQqeSMjkRounoumdn/yN6sv6eUqHq" +
            "BF+q530xAgIHjVANszFgOJlmarhQRdGIs5+q9eGIZM0K1zOuMqOAk8mY9AexiopnhEijWIySWJOtXhqb" +
            "k6U1g1JNd2VCY2OSGuuICgpJ2Zq1CU1Jw4BNVGbZvhr5XLxGcZsiu4jid5Pqe5yHiH6ug4/S96t2XyiS" +
            "iVtlfC61hKNOJb2YoDjYI8qsBfaQaDuJ9vI6vm+ZiD01WcAM9BCF64eQvwihGYOhGRwZjh9RVFCujkTb" +
            "BFlOeZ9rDwEDn+KkpLaXtp06kIGUFXhMDLw1EdMg5+7RiL2h1wjvZ/YqHKP6ojUzkT93D1vohJ7nayhS" +
            "q2SsBpynggVSjnh4Y6lGLGb/I5TtciD7gYY/aFQRx3OYB30Vq9HQR6Y2FdS01UBDBJ9kKUPIR3So4WMv" +
            "UcOBRoT+3hV9hQjs6nLto4+EnItu0XkqCk7akQozS1VLBKWuZ5AIo9yISu/p5DC+E//GI5zAe07z6CFr" +
            "4v6NJibU9OrTdITI25ilTpYssMmwaR+d6Qeb/6gvuK7tpt1Q3ydh9XxqknDaDWo8FhfGpj6/xeZWtOlI" +
            "WNmklvoxmMbSBqcLNAkDvnTocjlquYbzTVq5I2gTmtwPeQyT+pGGg1N4r6W4GtmXhvONrMucrMZSV27r" +
            "IajQUC/pfZrK2sC4nkgZmLgggsYi8xLVxg/ZUJEsZAYwlBeNxpikgt3slhzp8FSstEnVMCjOEqvKhlTq" +
            "hUFJ6OpB0fkeDU29JYU93QoYuLl7EiUAlekoIcC/8HR7diNtwmVCZ4nGUvx+1eueWa4yPArroP5rwwyu" +
            "0LvAhXh8cRKRuQgLi9jji95iKE0ox8H6WukMUukCkgMm+ZA66NM0yAsiNTVnTD9XHxMU/Umgw7QRMYaA" +
            "ZKFgvQp71qwwqieYy0jv6gyUCtEbqQqV6XhfI4Pnrgz/tf78c0M99tqZrguAg1rqDiRQRx8ZymACnEyd" +
            "Wgh1Xgr35PQ4XYOAgxB1vwnTYNvorOWDAKrg8fxeDIiLOrEcs2KAq6wy3XedKxfVHYzMzMlqGdz87fyt" +
            "KrfTC6b21fUdtR4U8+orknZYg6RZj8T9B+jrdzT7nEoRw7XFZGaKRBSqM8KVoXysFQdCVyRKgoKMYrrS" +
            "mIgUULP+n6Bq+I4crfqCEy4kKdiHcl8gyLgc2ppCiRThwhITLEiixvS0RWIKOjM0aIdQo654RHm5lZ5H" +
            "ReJEvl0I4hNN7RJZyPsUhg97KwUsWy+3Zv657g26iqUBzYYCKa7RQqzL7Prm7kENnH6043BcWdxIwvLS" +
            "01GY7X+MCKamtP8x9ABlS64ynXs3IpgucnVRKRglstxHJ1BjoBsZGnHUonNJn7MQWFk3x3oQdXxM7nMQ" +
            "VF1UZo2gniqFLF8feFHi+0V3tpg13XKg6AthwfvkzxLlPti9EjS2oD6D1dAAZVAHM6EOrVLdWzWJXhzd" +
            "0Fky4VzVDWV1M+uYmKyNj0RSaPaGq4hnQR2IKVEORpSz6sS+8U1AfLXc0re0+3vNH2f/o8eOFDB0XEsB" +
            "pgwJDYjegfx2j7P572Qb1sO7MzaCTDNYk7ixRSnsZz5YiYqyUqrTNYTcUaKEjGZ8HnXYRcN1DaiD9s7a" +
            "wKRK6y5ugt66ejHoQp6Erjaau6rEN027QDpSdVUV3cscr5E+TVKE3lyRSLjzyJR7rfYdwzMqh+rvp4sB" +
            "yVpxq9Y3SiriENbGEkkK9Zy4iYDl+cEmXI6l9+MLzyQSKaJwtdT2uxcrq16dbJIIJPZOl6LMSuUCYnih" +
            "b16P541qnEdRV2ce2g26Akf8qW79WMHNmWhmr0qh+jCzp6qOJDN7FTaVNr+45WF+omcWtQI+Yf3MpEkd" +
            "0CjIIbqn3OwwWM6pe/5Wz27Xrk3dZJ+mY6MkbgK7tJEI6To3ZLy44TphYt6mQYLfBPY2DcMTYGC3Opqk" +
            "GIfiQD7cgc7tqtJIDbHLh+OPDW8nR23ZNG8+45tWc9ujTwQ8KFql+P1tNHaiHnyW5Gb+VqpKm4aWlq58" +
            "K9aKiQXaV6Me0Ttz+XcoN2c7zjCmU3BMGvPhj9toatZQtPcaqyIzmYIimfSJmhLS2pgFOS2rzqGifO4e" +
            "pipXHYIWmyZ7bJNJes37fFJMVKgfJl5oTCpEnSuJpk237MEo9NtAYZPZ8KjHOSfL9UzT0e6Dmp7yFCeo" +
            "W2Y06UJrKw7MZNqDryRUyHpUQyz1qemL8oovlEJLU6o/SzRLovpL6om7kjGe7KmJzKl1l/qwYEcBlkJE" +
            "To/c1Q9p/hGJhuR9dKgmqUO4NP96P47WDHWMr0iLHURfU2QfXkmGXk2mvQprlj3q45Ixruixy5FAAB83" +
            "yU9L/Sll2a1BuJGZ/gknB8+SodmRtNm4H2/STLDzYj3gLGgmb8NcXQzd7JJEMteSsLYegocZXc0aS3XZ" +
            "laall2i0bhQX4qvdsi131kW/rD9L17a1CWIshcVUeuef9HoymgKkcHbp/FP9WcgF65RerY16UUutB/MF" +
            "dHOb/GiVihogfHyZ1P5H9eIDiM6fXPWMGchUsBdLiFeY4qJAVcfjnR13xeXM7a3LcZUxTXRSq2P7ahX9" +
            "MLXt21ezJXqzlEBTr9YUDfc53Pg4mUz48DGp27UneeHEPZQt6+drE4O9MvRpgFsfcx9DLXQ9gw26ytCB" +
            "12QfMVhFQrtOKaOmC7ZE5MC+IAJDP5wGFKm7UGzsgr7E+ikxYJH70ZNBGjeImOpD6/5q8nUdWB0OGwxI" +
            "49xYkYqKfmHwjy6iRp2qgJMZA+nzbLTu7xtTw4CmYa5RiGHZtZ4dJs1CsWaMMjMWVgQMKtYnOmrRYkLi" +
            "pOoJtXpvoFloGGBg0LKpPUAV1xuMs8Xjnolzgc8PgzNgLIqu/uFOjgZJoyGkXKRjNomi8sAYtohsi04L" +
            "jkYlpE4w2e+pgezumS3LTfJOuzblqYGcQSDbPLtjpdieLhR3kQ4iK1x1Oy+E0eq/l66u/aL7sVa/CXyA" +
            "p1WIsLBv7QwgNXx6oCIOl9ZE4wvU13rPID5FtQA6FnVZyC53fRWelHzWB7mpFQ3xM7UmkeNbOwv5a4OV" +
            "ZuZMZFV6h7GZJAyZVKrQBwSKfI0hsORYWx8gWXQ02600sqmBCtF3HV8LwEFzvWy4SQfFvdjpG4xrlgIB" +
            "eq/aUQdtjaAFDAgGJiEQreCpO/av6klSBwqoR/kpkiCmbNsIa2o73whr1WxWglVvZvwll1AvQQEf3yDm" +
            "akXrRszbQt+Kp8IkGvxJfylmnFphhTjh+WrTTODM1RzeiRv3xprOg+Cy5D44sWojHw7rM4IhElAbgmDr" +
            "lnd9FQcaoQZG0OxCqN3BdLFdUPi4yVAOtS6IIyudv5VdwmRCS4aGVL+K8dIL1pgu4pO1i9gzyz3FdBEH" +
            "hXbCxSKqHLdDJFE5JEQ0IefhY+K2amghPNGiM5zWGZTiJ3bG1IlpKbkBUyfaCJpT016oLHY/etGHb3Ji" +
            "bXSYw34a/IuZaxzWswLofq2emAAcLF9hqvpY15pZSayJ02bCXHQyzsasCDczPhEWcPm49gjHVlu/5zTo" +
            "FD3LR+sZrU3D4gw8WV0Dffqt5tmBa41NG0Cz3VOqZ8xosqrudB9HtiXNxQA3CUSJHGJ7XRNEJYAWev+0" +
            "9A3rE+MmZ1Czjv6fGLoeDXmdn+lCMArlUsVSiaO0ONwMAA+15TizfV6N4OpcYgOLU2Gmt6nANZqp01kN" +
            "PKZIZ0js6ZM4Lgzi4LrHSC/jvFFiG8wAkomjDLTcT4UOmhSKPmzYZaRfecgnGgJcshlIqjVn3vyR+vGo" +
            "jidYsqrsREtB3LkmU6WiGmrsh0yodh9aARd1roiVIrAuWoujOHiyGnwEkeCgGCfbG7rClu9iZP32prwk" +
            "FfVQ9O7lo360uSdUmeQ2qKUTe4Velil6dZDqS9n/TjloXJcEvcIUFsTFaIqR2AkdLJlvMIPrd3cfSMy8" +
            "QxIS0RKHHXGY3gNOFVIX8SaugwaS1PMiI2jqfpsQmHo9IAGBdZ9tJksIW9zaK6FaVsKyZBnUPIkYTbsg" +
            "fgUkVcP4N4ZqUWLZcH94maR1QENxUy/yZlL7bs5gFph4ODUY02EoMMFZ79p8Xw4OpXZo/TTfhfO69QWs" +
            "jVIZcaf5hZEIXmwGT1rGIcloUi5mvi8nCC0f4ZSZulIYxzGVlxViTfGKzcBJHRmciCRlN6gBru8517Wm" +
            "NShwkzIacbCXVXDoLyHjxcmeC72vAsoKLKjQEFVWkEiBLHG4nmEYmOQhSfBBJQ1xRJbHhDIYwwxPJUlq" +
            "Y8/o3o9JVi9zghXn7qmb0+o1GnlStaBHkSIRVaNrBbYqY7axOxqYwkeDRFVkJa4d2qvgxWA6B4OpUVF/" +
            "bgQbOhobLH+FRZa73o7DMc1ALo6ll8VJ+URJQt2X7i9xotiaY+RAfaL07YIhA3sBM42hsF+7TAc0zXFR" +
            "/y7JZFlCUs/Q8C3RNFGN5aWT7SEMii3lTCLGVKWVHnCCSd7MlsG6RakQJqVMH90rpkIzJkOXihKsU/uD" +
            "bRCUMSMJtClqX82ineu9KyujljZ+NcMJi+ptxGcQaaSInZSiugMN3hKai4dbYTGkeoF2atxW/zmtVP1g" +
            "feg1uHsKUHvSjovfzakaw1lOGHSuR9U09z7i5F2aqlftf6uXzYcoSsJ0NmTDKUgB/QhqBFGJg7oUd2UX" +
            "DQfDwh1vXr+0uv5reVurf+Onmzf3OLu+gvE0fHeIhskO0GDQ5kDiGORZonqpcpBp2Uot0hRDWPEI/Uuh" +
            "IV+YHVkEQhCBifFfTqRSgBKYgCrpVn+Tre3UrhdpEGMeJiwUa99A9RNap8zdg85qBtXTE9WcQf+TWikY" +
            "kKJtukMWC1Y7PaAm+ZG5EB+JMIdqZjXI8VxYUkZz43kuFCWBE7U4yIokheVyOSy3ikSh4ZDRMAZv9vJI" +
            "KDIRP5x4+JiSCSwKGWplx1fwE8xZujWvzWjcrw7946hyLIeqyvv3VEqoa9fE670TngQoh2513Gucm8TG" +
            "kIOeM2np9Ulc+wwMAGMBUaRBII9EVzuZ66awXPPhY+ZaIUD3BbRMwGtqxRemkQ5Sg7IwQ4MGKe6AkTif" +
            "1ox74pz0g14kgPTC6ifOHA7BFGdSF/iYa04NjkLHcNc3tbOYtzA7qRh2PDiKegyrv6Cl7JwsfHvjp677" +
            "XFWuszV7asNJCbmkePxYJRYVjV7UuAmJQOM44+GRVesLdD2mINQwVpD1H8JhVfInaJmT4wbaVhvZifIK" +
            "FKFvGuEeor8RqW1d3FsibqmXAFyMCpNVd3pewuHh6ieYKwxxkwUxIjPjA0ENdaRaHiRuAGtOK6FWoWYS" +
            "k+QnYdC1DGOOC1TqHHeYMKYVmbsHQZmU2shPMh8LFYDyk4epqOg8ePAHQQxOFzXbSWNsarbPcEIQucFm" +
            "8UB1FjVwtAwxGl/2v42iIHTvQOwa92Ho/KAZmD1J9Tn4YUNIlNs76JJR65bvh8iB/Uw4d7lhvX/fD5sd" +
            "z493s+dtnaLVSOEwH2FyJsYzUh8Gw1EOrfsrkjWDrJcRslQAfVPNJBDNGcNKOGCuSl+Qmv+Gvt3cpMwQ" +
            "k9YK0MGMzU200UlZFgMlTQTKQjeKFV8Y3gssFJLqH2aunbVpf4qT/5EUJzMgBj4QwE/n5GTaJku+gbbG" +
            "0/9j6U7+RxKauG6NjrG2OESq0DMsni7Eel60nkRor3kIqnsmROeI7ckqIDSII34e9/93JukJiMZPZ2+z" +
            "9v93DpL9lc6vD9XPXHtCjxpOBXnQWVNdw+Ytazilx+lqceX5pi7dgd82Datt6paQb/UOcH2McLVXXDx/" +
            "3rKmkSwUytp57htIhS8tSJbu9aUxY91l9Utf96Ut/aT7ue5wT5qrih9xfgnW6XEijsZSX537hs2xi70u" +
            "BwYVahq2udM1cM48TOPVY29aycTBm0Ysnt6T8z0T43z+v5gYZ0bMJ/h57uQoL/oJN2v6v5Ie5z+RD2cy" +
            "jY5tjIw0+meYovDnkA8yPkkCmv5Rjxnq40pk9blHI2t0cry/nUQVgXrt4oNPpJFB6U/emOjH3D+yFFA6" +
            "+Cgp5xrRBy/cyWHOTvqH5kCHkbgk5tDSSkiEClzkThlzyvBhoZ0cwlWj+wuGyWSudDRALANi/sKjuQ7M" +
            "7BogUY43RM2LkGgbL6LBNfXsI+hoyEc78ftWmQW4pW582Am/xHIfcRE+SFIlAfKwRrXpMTwHKNmxukYZ" +
            "eVp9uCHG+KBTcZTxOa6mY+wDvwNt8pAEGvDkN6CIqI0mM4r2iSFr7h5XmUG9kV3tjYfazos7sOkPCUxV" +
            "Nietc4Uhv0Xcx9+iftbcPaYMPjksg084JYADhcMJ/oj5LIK90RPRArJQh2ThI3Rprxk+HptBToGpSMfk" +
            "yk+Yn2EJuOg7rdcpG6pjgwqGLSFXzcFmnBUqPo69heTUU2uaJXsf82PXgrzr70w9vHuqNs69Ec1iDIIL" +
            "IgopR1rkyquv7rrLGDVY391oKBEOSx3Er0cN7q2nphXMNRj3pgCymQBy+lpj5+bVXVe5hdomU3zWjCkN" +
            "1ak2Zv8sJKym5YcYSfSNp192Elaz27ephNXp+r7WEn3h6IfBhNUqW4terdYLazIJpy6Spk5hmmgy5T52" +
            "UgHoN56XTGnbGHAU3TAJhg5PAVxMyQYGh8hHs7ek6TpoqiCitnGWIUwEDRLQ28xZIDXN3/DUSFNOZS/C" +
            "ZquJN3mWx6VHVvtLMxcxGIt45d4rG5xkBsUDEGPgG85DnWBSQOdj+Fyq5Rwxb4tBijSEBcyNKyA8EUI0" +
            "mVJKNI5aLgHNYIZGFUn1gcQeHN1YadowuTMkTEI+pZfNQuMMWuhOBtHIgBYKFOt7wGRVnqVLwK1aXDy9" +
            "5ax6OVgFFbiTDBEAiehnmdVjCoYtSTVMfBrVzmw9xGDFHuZ9qU6hrfs1Q0I0u1GUbDWUBA/6LN1rPtU1" +
            "YbLad+gi/FT9sZbcW9U0xQXKYhmWeiMYJLL+2e7Hmgwi+gYJ9XWa8iMVLB4sjGm99ixD/KeiOGw8kHW/" +
            "DqY55IMVWaT7fNg6j0F27tR2eFhS5F7vZCPXoopqe7uRjdWz++BmUtmYWN0juIfJzZG7l35Sy2HoEIMh" +
            "By8wBY4U5WoDAZkoqebhzMWNXc3frhxltCpo6IwQzsXCcbAzOxC/in9jTATZq/kpG+v3ktgngHx/RWci" +
            "hlTmhQnV+qOmTITpzSQxsRemTaBrHRKrpbBdSpxIxGYaV766dw266aQRakBGoxwNLGXH7TQErLGpHEqU" +
            "tXkcwOonme8gmPekxtJElRIDjjeXAtyO1m+mKctTLeBYWKneWtZd9kwI8k0I5F4w0LyarX50SHOV6Tk1" +
            "TSTWMq8mC7NHY2ALMgtom62G/YiejJ9YIgpjGlvdq7PVj01hoybvjcqU3ht+Ql9etC2qdaYNTuyjRSf6" +
            "rGstGTIFqn7pTK/FUVi5D1TPYBTLOfNcF3TtQmTqTOV2L0HR4dLrK9PxN3QvxF+Zm+KcLDTxvPRlVgO/" +
            "77pq8cWV6eAAB/uORlyuRGdsV17LgobtXbtUzH9r/rvrAnTwp4EGV29eNK+7Mt0AMwY4b3Fg76Uvz8mq" +
            "XRaHov3xXchCA9A8RKe6Z/bYsR6DbV+9yd9UjCLOeNildZNJQBAxAEpID/qNGnkpit4EUkBdaMynLAZV" +
            "Kxd9yctV9r0jJKlVqMGKxGxVRE4SCasYD1KmoqZhtrydqh1ASAiGiKyURXmxlfhV1A5HtakjlQwHsvI8" +
            "80XHPkvUTFYKGOKueTvVTksBQ1c5auiEHigYVpoaLMRByjlzU2NQhkVHQZtkbfTZAB9S47VQGwdzC6Mx" +
            "WQ4eIrylJJxwNbM1HXo03np5H/vQjsfHtJ2dk9nZOLkfR9ChQRsOXZ4K368T5dC3fLIXLnrL0EH02YsD" +
            "531NtplGUag6R7lIhz6SwjgOk7496UQb/VgtQRzek+bMS3C6LTAcfs3f3hq62NrsLY6p6ocbklFPPmwU" +
            "Y+uYVfemkD26219S5XyUv6z4MDYG6bYxsCfa+NN8gpRsT7SGTm84Qo9B5ZJSNBFYSd7W+mQYOIbAZzZA" +
            "YkBKMRYn4+8TL6h6U8KUFM1q1juJKQp1ll+11bGYQo3nTeJ4ZY3jtZgMgxllRhNJUauP/M0UwOQQ/32v" +
            "oWQMqT1Wk+smG2SbN4+pss18jnrrg3PuHu8TV+6ACrSu1Vn86UFRUsUqyTD9cSexGEGSe36eMVdECihb" +
            "U3ZYdyGzuSQmFbVAr0We0tEbA06l6tSc2rNONEmW7GoMthRjT/m6scDdR4iu/iyy2ereYvm0XWuapjzc" +
            "ufQIi+p8UbKYxGcyx76kRgvj4BhUSAsKYYWhqMXD6CZOPtlnmv4DmY84jevEmDtUL+kJoC0R9p1IO8YS" +
            "accf4pZonJggMWla8jFRYj/mxYnUKWnx8k4mao40bQEtge1r569LQw20TrJPFgLM51QIk2BvvUZnVTSM" +
            "NHn1DmJ+udiw2a/Xek3xHEMFnmkTMctlJzqev8oaGG1FsfHFVylZDXrs+aKZqIhiQdwiJKo9qa1xNAyg" +
            "VqkpE8P02gO75rebnPYgHiffEnAQGru58tluTNo8Q92kjEUnU+MRI5fWR0e+SfCuHqq+vtRM7v1ZC1SY" +
            "sak0hQQ/yIxJm1JOl0xZbw/2okygcsNUZOxgabGuec1f2PqUuZ7Ro7lYemnRQ2IOCmPZpeCuDprJxpQX" +
            "zOkh6m5RneitYTGoVdL9OQDDpatnPBi/t6yXCKfXdG3lzRKFfmzzwua/q6bTahhOXdysBeBk2yT+JE5N" +
            "AF3j3Fs1qcTSV8yWlnELyN5x2MTMRYssvGjysTJeeIlcsomoGbhkK4AUSSQSq56LfFJa2v8BiuO8og==";

        private struct PESection
        {
            public string Name;
            public uint VirtualAddress;
            public uint VirtualSize;
            public uint RawAddress;
            public uint RawSize;
        }

        private static int IndexOfPattern(byte[] source, byte[] pattern, int start, int count)
        {
            if (source == null || pattern == null || source.Length < pattern.Length) return -1;
            int end = Math.Min(source.Length - pattern.Length, start + count);
            for (int i = start; i <= end; i++)
            {
                bool match = true;
                for (int j = 0; j < pattern.Length; j++)
                {
                    if (source[i + j] != pattern[j])
                    {
                        match = false;
                        break;
                    }
                }
                if (match) return i;
            }
            return -1;
        }

        public static string NormalizeTargetExePath(string path)
        {
            if (string.IsNullOrEmpty(path)) return path;
            path = path.Trim('"', ' ');
            try
            {
                if (Directory.Exists(path))
                {
                    string candidate = Path.Combine(path, "SoulseekQt.exe");
                    if (File.Exists(candidate)) path = candidate;
                }
                path = Path.GetFullPath(path);
            }
            catch { }
            return path;
        }

        public static void ClearReadOnly(string path)
        {
            try
            {
                if (File.Exists(path))
                {
                    FileAttributes attrs = File.GetAttributes(path);
                    if ((attrs & FileAttributes.ReadOnly) == FileAttributes.ReadOnly)
                    {
                        File.SetAttributes(path, attrs & ~FileAttributes.ReadOnly);
                    }
                }
            }
            catch { }
        }

        public static string FindDefaultSoulseekPath()
        {
            try
            {
                Process[] procs = Process.GetProcessesByName("SoulseekQt");
                if (procs != null && procs.Length > 0)
                {
                    try
                    {
                        string fn = procs[0].MainModule.FileName;
                        if (File.Exists(fn)) return fn;
                    }
                    catch { }
                    finally
                    {
                        foreach (Process p in procs) { try { p.Dispose(); } catch { } }
                    }
                }
            }
            catch { }

            string localExe = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "SoulseekQt.exe");
            if (File.Exists(localExe)) return localExe;

            string default64 = @"C:\Program Files\SoulseekQt\SoulseekQt.exe";
            if (File.Exists(default64)) return default64;

            string default32 = @"C:\Program Files (x86)\SoulseekQt\SoulseekQt.exe";
            if (File.Exists(default32)) return default32;

            try
            {
                string localApp = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Programs\SoulseekQt\SoulseekQt.exe");
                if (File.Exists(localApp)) return localApp;

                string roamingApp = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), @"SoulseekQt\SoulseekQt.exe");
                if (File.Exists(roamingApp)) return roamingApp;
            }
            catch { }

            return null;
        }


        private static uint OffsetToRva(uint off, PESection[] sections)
        {
            for (int i = 0; i < sections.Length; i++)
            {
                if (off >= sections[i].RawAddress && off < sections[i].RawAddress + sections[i].RawSize)
                {
                    return off - sections[i].RawAddress + sections[i].VirtualAddress;
                }
            }
            return 0;
        }

        // Verifies whether a given offset contains a valid Qt QM blob compressed with Deflate
        private static bool IsValidQmBlob(byte[] bin, int pos, out int compLen, out int uncompLen)
        {
            compLen = 0;
            uncompLen = 0;
            if (bin == null || pos < 0 || pos + 10 >= bin.Length) return false;

            // Check RFC 1950 zlib header: 0x78 and ((0x7800 | b2) % 31 == 0)
            byte b1 = bin[pos + 8];
            byte b2 = bin[pos + 9];
            if (b1 != 0x78 || ((0x7800 | b2) % 31 != 0)) return false;

            compLen = (bin[pos] << 24) | (bin[pos + 1] << 16) | (bin[pos + 2] << 8) | bin[pos + 3];
            uncompLen = (bin[pos + 4] << 24) | (bin[pos + 5] << 16) | (bin[pos + 6] << 8) | bin[pos + 7];

            if (compLen < 10000 || compLen > 70000 || uncompLen < 30000 || uncompLen > 300000) return false;
            if (pos + 4 + compLen > bin.Length) return false;

            // Verify Qt QM magic header by decompressing the first 16 bytes:
            // 3c b8 64 18 ca ef 9c 95 cd 21 1c bf 60 a1 bd dd
            try
            {
                using (MemoryStream ms = new MemoryStream(bin, pos + 10, compLen - 6))
                using (DeflateStream ds = new DeflateStream(ms, CompressionMode.Decompress))
                {
                    byte[] magic = new byte[16];
                    int read = ds.Read(magic, 0, 16);
                    if (read == 16 &&
                        magic[0] == 0x3C && magic[1] == 0xB8 && magic[2] == 0x64 && magic[3] == 0x18 &&
                        magic[4] == 0xCA && magic[5] == 0xEF && magic[6] == 0x9C && magic[7] == 0x95 &&
                        magic[8] == 0xCD && magic[9] == 0x21 && magic[10] == 0x1C && magic[11] == 0xBF &&
                        magic[12] == 0x60 && magic[13] == 0xA1 && magic[14] == 0xBD && magic[15] == 0xDD)
                    {
                        return true;
                    }
                }
            }
            catch
            {
                return false;
            }
            return false;
        }

        public static bool ResolveDynamicOffsets(byte[] bin, out PatchOffsets offsets, out string failureReason)
        {
            offsets = new PatchOffsets
            {
                JumpZOffset = DefaultJumpZOffset,
                JumpNzOffset = DefaultJumpNzOffset,
                SpanishSlotOffset = DefaultSpanishSlotOffset,
                SpanishSlotSize = DefaultSpanishSlotSize,
                IsDynamic = false,
                DiagnosticSummary = "采用官方默认静态基址"
            };
            failureReason = null;

            if (bin == null || bin.Length < MinValidExeSize)
            {
                failureReason = "文件过小或为空";
                return false;
            }

            try
            {
                // Verify PE Header
                if (bin[0] != 0x4D || bin[1] != 0x5A)
                {
                    failureReason = "缺少有效 MZ 头";
                    return false;
                }

                int peOff = BitConverter.ToInt32(bin, 0x3C);
                if (peOff <= 0 || peOff + 250 > bin.Length ||
                    bin[peOff] != 0x50 || bin[peOff + 1] != 0x45 || bin[peOff + 2] != 0 || bin[peOff + 3] != 0)
                {
                    failureReason = "缺少有效 PE 签名";
                    return false;
                }

                int numSections = BitConverter.ToUInt16(bin, peOff + 6);
                int optHeaderSize = BitConverter.ToUInt16(bin, peOff + 20);
                int secTable = peOff + 24 + optHeaderSize;

                if (secTable + numSections * 40 > bin.Length)
                {
                    failureReason = "PE 节表截断";
                    return false;
                }

                PESection[] sections = new PESection[numSections];
                PESection textSec = new PESection();
                PESection rdataSec = new PESection();

                for (int i = 0; i < numSections; i++)
                {
                    int off = secTable + i * 40;
                    string sName = Encoding.UTF8.GetString(bin, off, 8).TrimEnd('\0');
                    sections[i] = new PESection
                    {
                        Name = sName,
                        VirtualSize = BitConverter.ToUInt32(bin, off + 8),
                        VirtualAddress = BitConverter.ToUInt32(bin, off + 12),
                        RawSize = BitConverter.ToUInt32(bin, off + 16),
                        RawAddress = BitConverter.ToUInt32(bin, off + 20)
                    };
                    if (sName == ".text") textSec = sections[i];
                    if (sName == ".rdata") rdataSec = sections[i];
                }

                // 1. Scan for "Language\0" string in .rdata (or entire binary)
                byte[] langBytes = new byte[] { 0x4C, 0x61, 0x6E, 0x67, 0x75, 0x61, 0x67, 0x65, 0x00 };
                int langOff = -1;
                if (rdataSec.RawSize > 0)
                {
                    langOff = IndexOfPattern(bin, langBytes, (int)rdataSec.RawAddress, (int)rdataSec.RawSize);
                }
                if (langOff < 0)
                {
                    langOff = IndexOfPattern(bin, langBytes, 0, bin.Length);
                }

                int foundJumpZ = -1;
                int foundJumpNz = -1;

                if (langOff > 0)
                {
                    uint langRva = OffsetToRva((uint)langOff, sections);
                    if (langRva > 0 && textSec.RawSize > 0)
                    {
                        int textStart = (int)textSec.RawAddress;
                        int textEnd = textStart + (int)textSec.RawSize - 7;
                        int langRefOff = -1;

                        for (int i = textStart; i < textEnd; i++)
                        {
                            // 7-byte lea reg, [rip + disp32] (48 8d or 4c 8d)
                            if ((bin[i] == 0x48 || bin[i] == 0x4C) && bin[i + 1] == 0x8D)
                            {
                                uint instrRva = OffsetToRva((uint)i, sections);
                                int disp = BitConverter.ToInt32(bin, i + 3);
                                if (instrRva + 7 + disp == langRva)
                                {
                                    langRefOff = i;
                                    break;
                                }
                            }
                        }

                        if (langRefOff != -1)
                        {
                            for (int i = langRefOff; i < langRefOff + 400 && i < bin.Length - 8; i++)
                            {
                                // test eax, eax -> 85 C0
                                if (bin[i] == 0x85 && bin[i + 1] == 0xC0)
                                {
                                    if (foundJumpZ == -1)
                                    {
                                        if ((bin[i + 2] == 0x0F && bin[i + 3] == 0x84) ||
                                            (bin[i + 2] == 0x90 && bin[i + 3] == 0x90))
                                        {
                                            foundJumpZ = i + 2;
                                        }
                                    }
                                    else if (foundJumpNz == -1)
                                    {
                                        if ((bin[i + 2] == 0x0F && bin[i + 3] == 0x85) ||
                                            (bin[i + 2] == 0x90 && bin[i + 3] == 0x90))
                                        {
                                            foundJumpNz = i + 2;
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // 2. Dynamic Consecutive Qt QM Slot Scanning
                // In official SoulseekQt client, translation QM payloads are embedded consecutively in the RCC data table.
                // Chain: Russian (index 0) -> Polish (index 1) -> Spanish (index 2) -> Estonian (index 3) ...
                int scanStart = (rdataSec.RawAddress > 0) ? (int)rdataSec.RawAddress : 0x200000;
                int scanEnd = (rdataSec.RawAddress > 0) ? (int)(rdataSec.RawAddress + rdataSec.RawSize - 20) : bin.Length - 20;

                List<int> qmOffsets = new List<int>();
                List<int> qmCompLens = new List<int>();

                for (int p = scanStart; p < scanEnd; p++)
                {
                    int cl, ucl;
                    if (IsValidQmBlob(bin, p, out cl, out ucl))
                    {
                        qmOffsets.Add(p);
                        qmCompLens.Add(cl);
                        p += 4 + cl - 1; // Advance past this blob
                    }
                }

                int foundSlot = -1;
                int foundSize = DefaultSpanishSlotSize;

                if (qmOffsets.Count >= 4)
                {
                    // Polish blob ends where Spanish slot begins
                    int polishEnd = qmOffsets[1] + 4 + qmCompLens[1];
                    int estonianStart = qmOffsets[3];
                    int calculatedCapacity = estonianStart - polishEnd - 4;

                    if (calculatedCapacity >= 18000 && calculatedCapacity <= 35000)
                    {
                        foundSlot = polishEnd;
                        foundSize = calculatedCapacity;
                    }
                }

                // Secondary fallback heuristic: look for known Estonian header if chain scan was incomplete
                if (foundSlot == -1)
                {
                    byte[] estHeader = new byte[] { 0x00, 0x00, 0x54, 0x5E, 0x00, 0x01, 0x64, 0xBB, 0x78, 0x9C };
                    int estOff = IndexOfPattern(bin, estHeader, 0, bin.Length);
                    if (estOff != -1)
                    {
                        int candidateSlot = estOff - DefaultSpanishSlotSize - 4;
                        if (candidateSlot > 0 && candidateSlot + 10 < bin.Length)
                        {
                            foundSlot = candidateSlot;
                            foundSize = estOff - candidateSlot - 4;
                        }
                    }
                }

                // Record dynamic matching result before fallback assignments
                bool dynamicMatched = (foundJumpZ != -1 && foundJumpNz != -1 && foundSlot != -1);

                // Fall back to default slot if needed
                if (foundSlot == -1)
                {
                    foundSlot = DefaultSpanishSlotOffset;
                    foundSize = DefaultSpanishSlotSize;
                }

                if (foundJumpZ == -1) foundJumpZ = DefaultJumpZOffset;
                if (foundJumpNz == -1) foundJumpNz = DefaultJumpNzOffset;

                offsets.JumpZOffset = foundJumpZ;
                offsets.JumpNzOffset = foundJumpNz;
                offsets.SpanishSlotOffset = foundSlot;
                offsets.SpanishSlotSize = foundSize;
                offsets.IsDynamic = dynamicMatched;

                if (dynamicMatched)
                {
                    offsets.DiagnosticSummary = string.Format(
                        "动态特征码匹配成功 (JumpZ: 0x{0:X}, JumpNz: 0x{1:X}, Slot: 0x{2:X}, 容量: {3} 字节)",
                        foundJumpZ, foundJumpNz, foundSlot, foundSize);
                }
                else
                {
                    offsets.DiagnosticSummary = string.Format(
                        "动态特征码未完全匹配，降级采用官方默认静态基址 (JumpZ: 0x{0:X}, JumpNz: 0x{1:X}, Slot: 0x{2:X}, 容量: {3} 字节)",
                        foundJumpZ, foundJumpNz, foundSlot, foundSize);
                }

                return true;
            }
            catch (Exception ex)
            {
                offsets.DiagnosticSummary = "动态解析降级为默认: " + ex.Message;
                return true; // Still allow fallback
            }
        }

        public static PatchStatus EvaluateFile(string path, out string message, out long fileSize, out bool backupExists, out PatchOffsets resolvedOffsets)
        {
            fileSize = 0;
            backupExists = false;
            resolvedOffsets = new PatchOffsets
            {
                JumpZOffset = DefaultJumpZOffset,
                JumpNzOffset = DefaultJumpNzOffset,
                SpanishSlotOffset = DefaultSpanishSlotOffset,
                SpanishSlotSize = DefaultSpanishSlotSize,
                IsDynamic = false,
                DiagnosticSummary = ""
            };

            path = NormalizeTargetExePath(path);
            if (string.IsNullOrEmpty(path) || !File.Exists(path))
            {
                message = "未找到目标文件";
                return PatchStatus.FileNotFound;
            }

            try
            {
                FileInfo fi = new FileInfo(path);
                fileSize = fi.Length;
                backupExists = File.Exists(path + ".bak");

                if (fileSize < MinValidExeSize)
                {
                    message = "文件体积过小 (非官方 64位客户端)";
                    return PatchStatus.CorruptedFile;
                }

                byte[] bin = File.ReadAllBytes(path);

                byte[] slskMarker = Encoding.ASCII.GetBytes("SoulseekQt");
                if (IndexOfPattern(bin, slskMarker, 0, bin.Length) == -1)
                {
                    message = "非官方客户端 (未检测到 SoulseekQt 特征标识)";
                    return PatchStatus.UnsupportedVersion;
                }

                string failReason;
                ResolveDynamicOffsets(bin, out resolvedOffsets, out failReason);

                int jz = resolvedOffsets.JumpZOffset;
                int jnz = resolvedOffsets.JumpNzOffset;
                int spOff = resolvedOffsets.SpanishSlotOffset;

                if (jz < 2 || jz + 6 > bin.Length || jnz < 2 || jnz + 6 > bin.Length || spOff + 10 > bin.Length)
                {
                    message = "文件结构异常 (超出文件边界)";
                    return PatchStatus.CorruptedFile;
                }

                // Check Jump instructions:
                // Original: test eax, eax (85 C0) followed by jz (0F 84) and jnz (0F 85)
                // Patched: NOP NOP (90 90 90 90 90 90)
                bool isCleanJz = (bin[jz - 2] == 0x85 && bin[jz - 1] == 0xC0 && bin[jz] == 0x0F && bin[jz + 1] == 0x84);
                bool isCleanJnz = (bin[jnz - 2] == 0x85 && bin[jnz - 1] == 0xC0 && bin[jnz] == 0x0F && bin[jnz + 1] == 0x85);

                bool isNopJz = (bin[jz] == 0x90 && bin[jz + 1] == 0x90 && bin[jz + 2] == 0x90 &&
                                bin[jz + 3] == 0x90 && bin[jz + 4] == 0x90 && bin[jz + 5] == 0x90);
                bool isNopJnz = (bin[jnz] == 0x90 && bin[jnz + 1] == 0x90 && bin[jnz + 2] == 0x90 &&
                                 bin[jnz + 3] == 0x90 && bin[jnz + 4] == 0x90 && bin[jnz + 5] == 0x90);

                // Check payload in Spanish slot:
                int currentLen = (bin[spOff] << 24) | (bin[spOff + 1] << 16) | (bin[spOff + 2] << 8) | bin[spOff + 3];
                int currentUncomp = (bin[spOff + 4] << 24) | (bin[spOff + 5] << 16) | (bin[spOff + 6] << 8) | bin[spOff + 7];

                // Official clean Spanish QM uncompressed length is 96,735.
                // Chinese QM uncompressed length across different translation revisions is ~60,000 - 85,000.
                bool isChinesePayload = (currentUncomp == UncompressedQmLength ||
                                        (currentUncomp != 96735 && currentUncomp >= 40000 && currentUncomp <= 120000));

                if (isNopJz && isNopJnz && isChinesePayload)
                {
                    message = "已安装简体中文汉化 (运行就绪)";
                    return PatchStatus.AlreadyPatched;
                }

                if (isCleanJz && isCleanJnz)
                {
                    message = "官方原版 (可安装汉化)";
                    return PatchStatus.OfficialEnglishReady;
                }

                message = "非标准版本或已被第三方修改";
                return PatchStatus.UnsupportedVersion;
            }
            catch (Exception ex)
            {
                message = "读取失败: " + ex.Message;
                return PatchStatus.CorruptedFile;
            }
        }

        public static int CloseRunningProcesses(Action<string> logCallback, bool wait)
        {
            int killed = 0;
            try
            {
                Process[] procs = Process.GetProcessesByName("SoulseekQt");
                if (procs != null && procs.Length > 0)
                {
                    foreach (Process p in procs)
                    {
                        try
                        {
                            if (logCallback != null) logCallback("检测到正在运行的 SoulseekQt 进程 (PID: " + p.Id + ")，正在请求安全退出...");
                            p.CloseMainWindow();
                            if (wait)
                            {
                                if (!p.WaitForExit(2000))
                                {
                                    p.Kill();
                                    p.WaitForExit(1000);
                                }
                            }
                            killed++;
                        }
                        catch { }
                        finally
                        {
                            try { p.Dispose(); } catch { }
                        }
                    }
                }
            }
            catch { }
            return killed;
        }

        public static bool ExecutePatch(string exePath, bool createBackup, Action<string> logCallback, out string errorMessage)
        {
            errorMessage = null;
            try
            {
                exePath = NormalizeTargetExePath(exePath);
                if (!File.Exists(exePath))
                {
                    errorMessage = "目标文件不存在: " + exePath;
                    return false;
                }

                if (logCallback != null) logCallback("正在读取 " + Path.GetFileName(exePath) + " 镜像...");
                byte[] fileBytes = File.ReadAllBytes(exePath);

                // 1. Basic PE & file size verification
                if (fileBytes.Length < MinValidExeSize)
                {
                    errorMessage = string.Format("目标文件体积过小 ({0} 字节)，非有效的 SoulseekQt 64位官方客户端", fileBytes.Length);
                    return false;
                }

                if (fileBytes[0] != 0x4D || fileBytes[1] != 0x5A)
                {
                    errorMessage = "目标文件非有效的 Windows PE 可执行程序 (缺少 MZ 标识)";
                    return false;
                }

                // 2. Binary identity check: Must be SoulseekQt executable
                byte[] slskMarker = Encoding.ASCII.GetBytes("SoulseekQt");
                if (IndexOfPattern(fileBytes, slskMarker, 0, fileBytes.Length) == -1)
                {
                    errorMessage = "目标文件不是 SoulseekQt 客户端 (未包含 SoulseekQt 特征标识)，已中止以防止破坏无关程序";
                    return false;
                }

                // 3. Resolve dynamic or fallback offsets
                PatchOffsets offsets;
                string failReason;
                ResolveDynamicOffsets(fileBytes, out offsets, out failReason);

                if (logCallback != null && !string.IsNullOrEmpty(offsets.DiagnosticSummary))
                {
                    logCallback("特征定位: " + offsets.DiagnosticSummary);
                }

                int jz = offsets.JumpZOffset;
                int jnz = offsets.JumpNzOffset;
                int slotOff = offsets.SpanishSlotOffset;
                int slotSize = offsets.SpanishSlotSize;

                // 4. Boundary verification
                if (jz < 2 || jz + 6 > fileBytes.Length ||
                    jnz < 2 || jnz + 6 > fileBytes.Length ||
                    slotOff < 0 || slotOff + 8 > fileBytes.Length)
                {
                    errorMessage = "计算出的补丁偏移超出文件边界，文件结构损坏或版本不兼容";
                    return false;
                }

                // 5. Instruction pattern validation at jz and jnz offsets
                // Original: test eax, eax (85 C0) followed by jz (0F 84) and jnz (0F 85)
                // Patched: NOP NOP (90 90 90 90 90 90)
                bool isCleanJz = (fileBytes[jz - 2] == 0x85 && fileBytes[jz - 1] == 0xC0 &&
                                 fileBytes[jz] == 0x0F && fileBytes[jz + 1] == 0x84);
                bool isNopJz = (fileBytes[jz] == 0x90 && fileBytes[jz + 1] == 0x90 && fileBytes[jz + 2] == 0x90 &&
                                fileBytes[jz + 3] == 0x90 && fileBytes[jz + 4] == 0x90 && fileBytes[jz + 5] == 0x90);

                bool isCleanJnz = (fileBytes[jnz - 2] == 0x85 && fileBytes[jnz - 1] == 0xC0 &&
                                   fileBytes[jnz] == 0x0F && fileBytes[jnz + 1] == 0x85);
                bool isNopJnz = (fileBytes[jnz] == 0x90 && fileBytes[jnz + 1] == 0x90 && fileBytes[jnz + 2] == 0x90 &&
                                 fileBytes[jnz + 3] == 0x90 && fileBytes[jnz + 4] == 0x90 && fileBytes[jnz + 5] == 0x90);

                if (!isCleanJz && !isNopJz)
                {
                    errorMessage = string.Format(
                        "待修改指令特征码校验失败！JumpZ 偏移 0x{0:X} 处的指令 (0x{1:X2} 0x{2:X2} 0x{3:X2} 0x{4:X2}) 不符合 SoulseekQt 预期指令 (85 C0 0F 84 / 90 90 90 90)，已中止以防损坏文件",
                        jz, fileBytes[jz - 2], fileBytes[jz - 1], fileBytes[jz], fileBytes[jz + 1]);
                    return false;
                }
                if (!isCleanJnz && !isNopJnz)
                {
                    errorMessage = string.Format(
                        "待修改指令特征码校验失败！JumpNz 偏移 0x{0:X} 处的指令 (0x{1:X2} 0x{2:X2} 0x{3:X2} 0x{4:X2}) 不符合 SoulseekQt 预期指令 (85 C0 0F 85 / 90 90 90 90)，已中止以防损坏文件",
                        jnz, fileBytes[jnz - 2], fileBytes[jnz - 1], fileBytes[jnz], fileBytes[jnz + 1]);
                    return false;
                }

                // 6. Validate target resource slot content (Anti-blind-patching defense)
                int currentCompLen, currentUncompLen;
                if (!IsValidQmBlob(fileBytes, slotOff, out currentCompLen, out currentUncompLen))
                {
                    errorMessage = string.Format(
                        "待替换资源槽位校验失败！偏移 0x{0:X} 处的原始数据不符合 Qt QM 语言包结构（非有效西班牙语/中文语言包槽位），已中止操作以防止二进制损坏",
                        slotOff);
                    return false;
                }

                // 7. Payload capacity check
                byte[] compressedQm = Convert.FromBase64String(ChineseQmBase64);
                int newLen = compressedQm.Length + 4;
                int uncompLen = UncompressedQmLength;

                if (newLen > slotSize)
                {
                    errorMessage = string.Format("资源包大小 ({0} 字节) 超过槽位容量 ({1} 字节)", newLen, slotSize);
                    return false;
                }

                if (slotOff + 4 + newLen > fileBytes.Length)
                {
                    errorMessage = "资源槽位写入范围超出文件末尾";
                    return false;
                }

                // 8. Safety Backup creation (performed ONLY after all validations pass)
                string bakPath = exePath + ".bak";
                if (createBackup && !File.Exists(bakPath))
                {
                    if (isCleanJz && isCleanJnz)
                    {
                        if (logCallback != null) logCallback("正在创建官方原版安全备份: " + bakPath);
                        ClearReadOnly(bakPath);
                        File.Copy(exePath, bakPath, true);
                        if (logCallback != null) logCallback("原版安全备份创建成功！");
                    }
                    else
                    {
                        if (logCallback != null) logCallback("提示：当前文件已被修改或已汉化，跳过创建备份以避免覆盖破坏原版备份");
                    }
                }
                else if (File.Exists(bakPath))
                {
                    if (logCallback != null) logCallback("检测到已有原版备份，保留现有备份: " + bakPath);
                }

                // 9. Apply NOP Jump Instructions
                if (logCallback != null) logCallback("正在打入启动语言加载补丁 (NOP 引导分支)...");
                for (int i = 0; i < 6; i++)
                {
                    fileBytes[jz + i] = 0x90; // NOP
                    fileBytes[jnz + i] = 0x90; // NOP
                }

                // 10. Inject Chinese QM
                if (logCallback != null) logCallback(string.Format("正在注入全量简体中文 Qt QM 资源包 (549条词条，槽位: 0x{0:X})...", slotOff));
                fileBytes[slotOff + 0] = (byte)((newLen >> 24) & 0xFF);
                fileBytes[slotOff + 1] = (byte)((newLen >> 16) & 0xFF);
                fileBytes[slotOff + 2] = (byte)((newLen >> 8) & 0xFF);
                fileBytes[slotOff + 3] = (byte)(newLen & 0xFF);

                fileBytes[slotOff + 4] = (byte)((uncompLen >> 24) & 0xFF);
                fileBytes[slotOff + 5] = (byte)((uncompLen >> 16) & 0xFF);
                fileBytes[slotOff + 6] = (byte)((uncompLen >> 8) & 0xFF);
                fileBytes[slotOff + 7] = (byte)(uncompLen & 0xFF);

                Array.Copy(compressedQm, 0, fileBytes, slotOff + 8, compressedQm.Length);

                int endOfNew = slotOff + 4 + newLen;
                int endOfOld = slotOff + 4 + slotSize;
                for (int i = endOfNew; i < endOfOld && i < fileBytes.Length; i++)
                {
                    fileBytes[i] = 0x00;
                }

                if (logCallback != null) logCallback("正在写回文件系统...");
                
                string tempPath = exePath + ".new.tmp";
                bool written = false;
                Exception lastEx = null;
                for (int attempt = 0; attempt < 5; attempt++)
                {
                    try
                    {
                        ClearReadOnly(exePath);
                        ClearReadOnly(tempPath);
                        File.WriteAllBytes(tempPath, fileBytes);
                        try
                        {
                            File.Replace(tempPath, exePath, null);
                        }
                        catch
                        {
                            File.Copy(tempPath, exePath, true);
                            try { File.Delete(tempPath); } catch { }
                        }
                        ClearReadOnly(exePath);
                        written = true;
                        break;
                    }
                    catch (Exception ex)
                    {
                        lastEx = ex;
                        try { if (File.Exists(tempPath)) File.Delete(tempPath); } catch { }
                        System.Threading.Thread.Sleep(200);
                    }
                }
                try { if (File.Exists(tempPath)) File.Delete(tempPath); } catch { }

                if (!written)
                {
                    throw lastEx != null ? lastEx : new IOException("写入目标文件失败");
                }

                if (logCallback != null) logCallback("★ 恭喜！SoulseekQt 简体中文汉化成功打入！");
                return true;
            }
            catch (Exception ex)
            {
                errorMessage = ex.Message;
                return false;
            }
        }

        public static bool ExecuteRestore(string exePath, Action<string> logCallback, out string errorMessage)
        {
            errorMessage = null;
            try
            {
                exePath = NormalizeTargetExePath(exePath);
                string bakPath = exePath + ".bak";
                if (!File.Exists(bakPath))
                {
                    errorMessage = "未找到备份文件: " + bakPath;
                    return false;
                }

                FileInfo bakFi = new FileInfo(bakPath);
                if (bakFi.Length < MinValidExeSize)
                {
                    errorMessage = string.Format("备份文件体积过小 ({0} 字节)，文件已损坏或不完整，中止还原以防损坏程序", bakFi.Length);
                    return false;
                }

                byte[] bakHeader = new byte[2];
                using (FileStream fs = File.OpenRead(bakPath))
                {
                    if (fs.Read(bakHeader, 0, 2) != 2 || bakHeader[0] != 0x4D || bakHeader[1] != 0x5A)
                    {
                        errorMessage = "备份文件非有效 Windows PE 可执行文件 (缺少 MZ 标识)，中止还原以防损坏程序";
                        return false;
                    }
                }

                if (logCallback != null) logCallback("正在从原版备份恢复: " + bakPath);

                ClearReadOnly(exePath);
                ClearReadOnly(bakPath);

                string tempPath = exePath + ".restore.tmp";
                bool restored = false;
                Exception lastEx = null;
                for (int attempt = 0; attempt < 5; attempt++)
                {
                    try
                    {
                        ClearReadOnly(tempPath);
                        File.Copy(bakPath, tempPath, true);
                        ClearReadOnly(tempPath);
                        try
                        {
                            File.Replace(tempPath, exePath, null);
                        }
                        catch
                        {
                            File.Copy(tempPath, exePath, true);
                            try { File.Delete(tempPath); } catch { }
                        }
                        ClearReadOnly(exePath);
                        restored = true;
                        break;
                    }
                    catch (Exception ex)
                    {
                        lastEx = ex;
                        try { if (File.Exists(tempPath)) File.Delete(tempPath); } catch { }
                        System.Threading.Thread.Sleep(200);
                    }
                }
                try { if (File.Exists(tempPath)) File.Delete(tempPath); } catch { }

                if (!restored)
                {
                    throw lastEx != null ? lastEx : new IOException("还原文件写入失败");
                }

                if (logCallback != null) logCallback("★ 恭喜！已成功还原为官方原版！");
                return true;
            }
            catch (Exception ex)
            {
                errorMessage = ex.Message;
                return false;
            }
        }
    }

    public class PatcherForm : Form
    {
        private Panel pnlHeader;
        private PictureBox picLogo;
        private Label lblHeaderTitle;
        private Label lblHeaderSubtitle;
        private Panel pnlHeaderDivider;

        private Panel pnlPathCard;
        private Label lblPathHeader;
        private Label lblDetectSource;
        private TextBox txtPath;
        private Button btnBrowse;

        private Panel pnlStatusCard;
        private Label lblStatusSection;
        private Label lblChineseStatusKey;
        private Label lblChineseStatusPill;
        private Label lblBackupStatusKey;
        private Label lblBackupStatusPill;

        private Panel pnlActionCard;
        private Button btnPatch;
        private Button btnRestore;
        private CheckBox chkAutoLaunch;

        private Panel pnlLogCard;
        private Label lblLogHeader;
        private TextBox txtLog;


        private AutoAction pendingAutoAction = AutoAction.None;
        private bool initialAutoLaunch = true;
        private bool isOperating = false;
        private Icon loadedAppIcon = null;
        private Bitmap loadedLogoBitmap = null;

        public PatcherForm(string initialPath, AutoAction autoAction, bool autoLaunch = true)
        {
            this.initialAutoLaunch = autoLaunch;
            InitializeComponent();
            this.pendingAutoAction = autoAction;

            initialPath = PatcherEngine.NormalizeTargetExePath(initialPath);

            if (!string.IsNullOrEmpty(initialPath) && File.Exists(initialPath))
            {
                txtPath.Text = initialPath;
                AppendLog("已载入指定目标文件: " + initialPath);
                RefreshFileStatus();
            }
            else
            {
                DetectSoulseekPath();
            }

            this.Shown += new EventHandler(PatcherForm_Shown);
            this.FormClosing += new FormClosingEventHandler(PatcherForm_FormClosing);
        }

        private void PatcherForm_FormClosing(object sender, FormClosingEventArgs e)
        {
            if (isOperating)
            {
                e.Cancel = true;
                MessageBox.Show("正在执行文件操作，请稍候...", "提示", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            try
            {
                if (loadedLogoBitmap != null) { loadedLogoBitmap.Dispose(); loadedLogoBitmap = null; }
                if (loadedAppIcon != null) { loadedAppIcon.Dispose(); loadedAppIcon = null; }
            }
            catch { }
        }

        private void PatcherForm_Shown(object sender, EventArgs e)
        {
            if (pendingAutoAction == AutoAction.Patch)
            {
                pendingAutoAction = AutoAction.None;
                AppendLog("已通过管理员提权授权，正在自动执行汉化...");
                btnPatch_Click(this, EventArgs.Empty);
            }
            else if (pendingAutoAction == AutoAction.Restore)
            {
                pendingAutoAction = AutoAction.None;
                AppendLog("已通过管理员提权授权，正在自动执行官方原版恢复...");
                btnRestore_Click(this, EventArgs.Empty);
            }
        }

        private void InitializeComponent()
        {
            this.Text = "SoulseekQt 简体中文汉化补丁器";
            this.ClientSize = new Size(710, 580);
            this.MinimumSize = new Size(680, 550);
            this.StartPosition = FormStartPosition.CenterScreen;
            this.FormBorderStyle = FormBorderStyle.FixedSingle;
            this.MaximizeBox = false;
            this.BackColor = Color.FromArgb(248, 249, 250); // Clean modern neutral surface
            this.Font = new Font("Microsoft YaHei UI", 9F, FontStyle.Regular, GraphicsUnit.Point);
            this.AutoScaleDimensions = new SizeF(96F, 96F);
            this.AutoScaleMode = AutoScaleMode.Dpi;

            // Load application icon
            try
            {
                string iconPath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app.ico");
                if (File.Exists(iconPath))
                {
                    loadedAppIcon = new Icon(iconPath);
                }
                else
                {
                    loadedAppIcon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                }
                if (loadedAppIcon != null)
                {
                    this.Icon = loadedAppIcon;
                }
            }
            catch { }

            int leftMargin = 20;
            int cardWidth = 670;

            // -------------------------------------------------------------
            // 1. Header (Windows 11 Fluent style header, integrated, neutral white)
            // -------------------------------------------------------------
            pnlHeader = new Panel();
            pnlHeader.Location = new Point(0, 0);
            pnlHeader.Size = new Size(710, 76);
            pnlHeader.Dock = DockStyle.Top;
            pnlHeader.BackColor = Color.White;

            picLogo = new PictureBox();
            picLogo.Location = new Point(22, 16);
            picLogo.Size = new Size(44, 44);
            picLogo.SizeMode = PictureBoxSizeMode.Zoom;
            if (this.Icon != null)
            {
                loadedLogoBitmap = this.Icon.ToBitmap();
                picLogo.Image = loadedLogoBitmap;
            }
            pnlHeader.Controls.Add(picLogo);

            lblHeaderTitle = new Label();
            lblHeaderTitle.Text = "SoulseekQt 简体中文原生汉化补丁";
            lblHeaderTitle.Font = new Font("Microsoft YaHei UI", 12.5F, FontStyle.Bold);
            lblHeaderTitle.ForeColor = Color.FromArgb(15, 23, 42); // Slate 900
            lblHeaderTitle.AutoSize = true;
            lblHeaderTitle.Location = new Point(78, 14);
            pnlHeader.Controls.Add(lblHeaderTitle);

            lblHeaderSubtitle = new Label();
            lblHeaderSubtitle.Text = "100% 纯文件操作 · 零注册表残留 · 自动安全备份 · 一键无痕还原";
            lblHeaderSubtitle.Font = new Font("Microsoft YaHei UI", 8.5F, FontStyle.Regular);
            lblHeaderSubtitle.ForeColor = Color.FromArgb(100, 116, 139); // Slate 500
            lblHeaderSubtitle.AutoSize = true;
            lblHeaderSubtitle.Location = new Point(80, 43);
            pnlHeader.Controls.Add(lblHeaderSubtitle);

            pnlHeaderDivider = new Panel();
            pnlHeaderDivider.Dock = DockStyle.Bottom;
            pnlHeaderDivider.Height = 1;
            pnlHeaderDivider.BackColor = Color.FromArgb(226, 232, 240); // Subtle Slate border
            pnlHeader.Controls.Add(pnlHeaderDivider);

            this.Controls.Add(pnlHeader);

            // -------------------------------------------------------------
            // 2. Card 1: Installation Path Card
            // -------------------------------------------------------------
            pnlPathCard = CreateCardPanel(leftMargin, 90, cardWidth, 80);

            lblPathHeader = new Label();
            lblPathHeader.Text = "SoulseekQt 安装主程序路径";
            lblPathHeader.Font = new Font("Microsoft YaHei UI", 9F, FontStyle.Bold);
            lblPathHeader.ForeColor = Color.FromArgb(30, 41, 59); // Slate 800
            lblPathHeader.Location = new Point(14, 12);
            lblPathHeader.AutoSize = true;
            pnlPathCard.Controls.Add(lblPathHeader);

            lblDetectSource = new Label();
            lblDetectSource.Text = "自动搜索中...";
            lblDetectSource.Font = new Font("Microsoft YaHei UI", 8.2F, FontStyle.Regular);
            lblDetectSource.ForeColor = Color.FromArgb(100, 116, 139);
            lblDetectSource.Location = new Point(220, 14);
            lblDetectSource.AutoSize = true;
            pnlPathCard.Controls.Add(lblDetectSource);

            txtPath = new TextBox();
            txtPath.Location = new Point(14, 38);
            txtPath.Size = new Size(538, 26);
            txtPath.Font = new Font("Microsoft YaHei UI", 9F);
            txtPath.ForeColor = Color.FromArgb(15, 23, 42);
            txtPath.TextChanged += new EventHandler(txtPath_TextChanged);
            pnlPathCard.Controls.Add(txtPath);

            btnBrowse = CreateStyledButton("浏览...", Color.White, Color.FromArgb(51, 65, 85), Color.FromArgb(203, 213, 225));
            btnBrowse.Location = new Point(562, 36);
            btnBrowse.Size = new Size(94, 30);
            btnBrowse.Click += new EventHandler(btnBrowse_Click);
            pnlPathCard.Controls.Add(btnBrowse);

            this.Controls.Add(pnlPathCard);

            // -------------------------------------------------------------
            // 3. Card 2: Status & Backup Card (Two-row layout for high-DPI & long text)
            // -------------------------------------------------------------
            pnlStatusCard = CreateCardPanel(leftMargin, 180, cardWidth, 82);

            lblStatusSection = new Label();
            lblStatusSection.Text = "程序与备份状态";
            lblStatusSection.Font = new Font("Microsoft YaHei UI", 9F, FontStyle.Bold);
            lblStatusSection.ForeColor = Color.FromArgb(30, 41, 59);
            lblStatusSection.Location = new Point(14, 10);
            lblStatusSection.AutoSize = true;
            pnlStatusCard.Controls.Add(lblStatusSection);

            lblChineseStatusKey = new Label();
            lblChineseStatusKey.Text = "汉化状态：";
            lblChineseStatusKey.ForeColor = Color.FromArgb(100, 116, 139);
            lblChineseStatusKey.Location = new Point(14, 33);
            lblChineseStatusKey.AutoSize = true;
            lblChineseStatusKey.Margin = Padding.Empty;
            pnlStatusCard.Controls.Add(lblChineseStatusKey);

            lblChineseStatusPill = new Label();
            lblChineseStatusPill.Text = "检测中...";
            lblChineseStatusPill.Font = new Font("Microsoft YaHei UI", 9F, FontStyle.Bold);
            lblChineseStatusPill.Location = new Point(lblChineseStatusKey.Right + 6, 33);
            lblChineseStatusPill.AutoSize = true;
            lblChineseStatusPill.Margin = Padding.Empty;
            lblChineseStatusPill.Padding = new Padding(0);
            lblChineseStatusPill.BackColor = Color.Transparent;
            pnlStatusCard.Controls.Add(lblChineseStatusPill);
            lblChineseStatusPill.BringToFront();

            lblBackupStatusKey = new Label();
            lblBackupStatusKey.Text = "官方备份：";
            lblBackupStatusKey.ForeColor = Color.FromArgb(100, 116, 139);
            lblBackupStatusKey.Location = new Point(14, 57);
            lblBackupStatusKey.AutoSize = true;
            lblBackupStatusKey.Margin = Padding.Empty;
            pnlStatusCard.Controls.Add(lblBackupStatusKey);

            lblBackupStatusPill = new Label();
            lblBackupStatusPill.Text = "检测中...";
            lblBackupStatusPill.Font = new Font("Microsoft YaHei UI", 9F, FontStyle.Bold);
            lblBackupStatusPill.Location = new Point(lblBackupStatusKey.Right + 6, 57);
            lblBackupStatusPill.AutoSize = true;
            lblBackupStatusPill.Margin = Padding.Empty;
            lblBackupStatusPill.Padding = new Padding(0);
            lblBackupStatusPill.BackColor = Color.Transparent;
            pnlStatusCard.Controls.Add(lblBackupStatusPill);
            lblBackupStatusPill.BringToFront();

            this.Controls.Add(pnlStatusCard);

            // -------------------------------------------------------------
            // 4. Card 3: Action Buttons & Options
            // -------------------------------------------------------------
            pnlActionCard = new Panel();
            pnlActionCard.Location = new Point(leftMargin, 270);
            pnlActionCard.Size = new Size(cardWidth, 48);
            pnlActionCard.BackColor = Color.Transparent;

            // Primary Windows 11 Accent Blue Button
            btnPatch = new Button();
            btnPatch.Text = "一键安装汉化";
            btnPatch.Location = new Point(0, 3);
            btnPatch.Size = new Size(200, 42);
            btnPatch.BackColor = Color.FromArgb(0, 103, 192); // Windows 11 Accent Blue
            btnPatch.ForeColor = Color.White;
            btnPatch.Font = new Font("Microsoft YaHei UI", 9.5F, FontStyle.Bold);
            btnPatch.FlatStyle = FlatStyle.Flat;
            btnPatch.FlatAppearance.BorderSize = 0;
            btnPatch.FlatAppearance.MouseOverBackColor = Color.FromArgb(24, 121, 206);
            btnPatch.FlatAppearance.MouseDownBackColor = Color.FromArgb(0, 95, 184);
            btnPatch.Cursor = Cursors.Hand;
            btnPatch.Click += new EventHandler(btnPatch_Click);
            btnPatch.EnabledChanged += (s, e) => {
                btnPatch.BackColor = btnPatch.Enabled ? Color.FromArgb(0, 103, 192) : Color.FromArgb(203, 213, 225);
            };
            pnlActionCard.Controls.Add(btnPatch);

            // Secondary Neutral Outline Button
            btnRestore = CreateStyledButton("一键恢复官方原版", Color.White, Color.FromArgb(51, 65, 85), Color.FromArgb(203, 213, 225));
            btnRestore.Location = new Point(210, 3);
            btnRestore.Size = new Size(200, 42);
            btnRestore.Font = new Font("Microsoft YaHei UI", 9.5F, FontStyle.Bold);
            btnRestore.Click += new EventHandler(btnRestore_Click);
            pnlActionCard.Controls.Add(btnRestore);

            chkAutoLaunch = new CheckBox();
            chkAutoLaunch.Text = "汉化完成后自动启动 SoulseekQt";
            chkAutoLaunch.Location = new Point(430, 13);
            chkAutoLaunch.AutoSize = true;
            chkAutoLaunch.Checked = this.initialAutoLaunch;
            chkAutoLaunch.ForeColor = Color.FromArgb(51, 65, 85);
            chkAutoLaunch.Font = new Font("Microsoft YaHei UI", 9F);
            pnlActionCard.Controls.Add(chkAutoLaunch);

            this.Controls.Add(pnlActionCard);

            // -------------------------------------------------------------
            // 5. Card 4: Operation Log
            // -------------------------------------------------------------
            pnlLogCard = CreateCardPanel(leftMargin, 326, cardWidth, 238);

            lblLogHeader = new Label();
            lblLogHeader.Text = "操作日志与诊断输出";
            lblLogHeader.Font = new Font("Microsoft YaHei UI", 9F, FontStyle.Bold);
            lblLogHeader.ForeColor = Color.FromArgb(30, 41, 59);
            lblLogHeader.Location = new Point(14, 10);
            lblLogHeader.AutoSize = true;
            pnlLogCard.Controls.Add(lblLogHeader);

            txtLog = new TextBox();
            txtLog.Multiline = true;
            txtLog.ReadOnly = true;
            txtLog.ScrollBars = ScrollBars.Vertical;
            txtLog.BackColor = Color.FromArgb(248, 250, 252); // Slate 50
            txtLog.ForeColor = Color.FromArgb(51, 65, 85);    // Slate 700
            txtLog.BorderStyle = BorderStyle.None;
            txtLog.Font = new Font("Consolas", 8.8F, FontStyle.Regular, GraphicsUnit.Point);
            txtLog.Location = new Point(14, 34);
            txtLog.Size = new Size(cardWidth - 28, 190);
            pnlLogCard.Controls.Add(txtLog);

            this.Controls.Add(pnlLogCard);

            SetupDragAndDrop(this);
        }

        private void SetupDragAndDrop(Control c)
        {
            if (c == null) return;
            c.AllowDrop = true;
            c.DragEnter += new DragEventHandler(Control_DragEnter);
            c.DragOver += new DragEventHandler(Control_DragOver);
            c.DragDrop += new DragEventHandler(Control_DragDrop);
            foreach (Control child in c.Controls)
            {
                SetupDragAndDrop(child);
            }
        }

        private void Control_DragEnter(object sender, DragEventArgs e)
        {
            if (!isOperating && e.Data.GetDataPresent(DataFormats.FileDrop))
            {
                e.Effect = DragDropEffects.Copy;
            }
            else
            {
                e.Effect = DragDropEffects.None;
            }
        }

        private void Control_DragOver(object sender, DragEventArgs e)
        {
            if (!isOperating && e.Data.GetDataPresent(DataFormats.FileDrop))
            {
                e.Effect = DragDropEffects.Copy;
            }
            else
            {
                e.Effect = DragDropEffects.None;
            }
        }

        private void Control_DragDrop(object sender, DragEventArgs e)
        {
            if (isOperating) return;
            try
            {
                string[] files = (string[])e.Data.GetData(DataFormats.FileDrop);
                if (files != null && files.Length > 0)
                {
                    string p = PatcherEngine.NormalizeTargetExePath(files[0]);
                    if (File.Exists(p))
                    {
                        txtPath.Text = p;
                        lblDetectSource.Text = "来源：拖拽文件载入";
                        AppendLog("【拖拽载入】已成功载入文件: " + p);
                        RefreshFileStatus();
                    }
                    else
                    {
                        AppendLog("【拖拽提示】未找到有效的可执行文件: " + files[0]);
                    }
                }
            }
            catch { }
        }

        private Panel CreateCardPanel(int x, int y, int width, int height)
        {
            Panel p = new Panel();
            p.Location = new Point(x, y);
            p.Size = new Size(width, height);
            p.BackColor = Color.White;
            p.Paint += (s, e) =>
            {
                Panel panel = (Panel)s;
                using (Pen pen = new Pen(Color.FromArgb(226, 232, 240), 1))
                {
                    e.Graphics.DrawRectangle(pen, 0, 0, panel.ClientSize.Width - 1, panel.ClientSize.Height - 1);
                }
            };
            return p;
        }

        private Button CreateStyledButton(string text, Color bg, Color fg, Color borderColor)
        {
            Button btn = new Button();
            btn.Text = text;
            btn.BackColor = bg;
            btn.ForeColor = fg;
            btn.FlatStyle = FlatStyle.Flat;
            btn.FlatAppearance.BorderColor = borderColor;
            btn.FlatAppearance.BorderSize = 1;
            btn.FlatAppearance.MouseOverBackColor = Color.FromArgb(241, 245, 249);
            btn.FlatAppearance.MouseDownBackColor = Color.FromArgb(226, 232, 240);
            btn.Cursor = Cursors.Hand;
            return btn;
        }

        private void AppendLog(string message)
        {
            string time = DateTime.Now.ToString("HH:mm:ss");
            txtLog.AppendText(string.Format("[{0}] {1}\r\n", time, message));
            txtLog.Update();
            Application.DoEvents();
        }

        private static bool IsAdministrator()
        {
            try
            {
                WindowsIdentity identity = WindowsIdentity.GetCurrent();
                WindowsPrincipal principal = new WindowsPrincipal(identity);
                return principal.IsInRole(WindowsBuiltInRole.Administrator);
            }
            catch
            {
                return false;
            }
        }

        private bool TryElevateIfNeeded(string targetPath, AutoAction action)
        {
            targetPath = PatcherEngine.NormalizeTargetExePath(targetPath);
            if (IsAdministrator()) return true;

            bool needElevation = false;
            try
            {
                string dir = Path.GetDirectoryName(targetPath);
                string testFile = Path.Combine(dir, ".~test_write.tmp");
                using (FileStream fs = File.Create(testFile, 1, FileOptions.DeleteOnClose)) { }
            }
            catch
            {
                needElevation = true;
            }

            if (needElevation)
            {
                AppendLog("目标目录受 Windows 系统保护，正在请求管理员提权...");
                try
                {
                    string safePath = targetPath.TrimEnd('\\');
                    ProcessStartInfo psi = new ProcessStartInfo(Application.ExecutablePath);
                    psi.Verb = "runas";
                    string flag = (action == AutoAction.Restore) ? "--auto-restore" : "--auto-patch";
                    string launchArg = (chkAutoLaunch != null && !chkAutoLaunch.Checked) ? " --no-launch" : "";
                    psi.Arguments = string.Format("{0} \"{1}\"{2}", flag, safePath, launchArg);
                    using (Process p = Process.Start(psi)) { }
                    Application.Exit();
                    return false;
                }
                catch (Exception)
                {
                    AppendLog("【提权失败】用户取消了管理员授权。");
                    MessageBox.Show(
                        "修改目标目录中的 SoulseekQt 需要管理员权限。\n\n请在弹出的系统提示中点击“是”，或右键以管理员身份运行本补丁器。",
                        "权限提示",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Warning);
                    return false;
                }
            }

            return true;
        }

        private string FindSoulseekInString(string text)
        {
            if (string.IsNullOrEmpty(text)) return null;
            for (char d = 'A'; d <= 'Z'; d++)
            {
                string prefix = d + @":\\";
                int idx = text.IndexOf(prefix, StringComparison.OrdinalIgnoreCase);
                while (idx != -1)
                {
                    int end = text.IndexOf(".exe", idx, StringComparison.OrdinalIgnoreCase);
                    if (end != -1 && end - idx < 260)
                    {
                        string candidate = text.Substring(idx, end + 4 - idx);
                        if (candidate.EndsWith("SoulseekQt.exe", StringComparison.OrdinalIgnoreCase) && File.Exists(candidate))
                        {
                            return candidate;
                        }
                    }
                    idx = text.IndexOf(prefix, idx + 1, StringComparison.OrdinalIgnoreCase);
                }
            }
            return null;
        }

        // Resolves target exe from Windows .lnk shortcut without COM interop
        private string ResolveLnkTarget(string lnkPath)
        {
            try
            {
                byte[] bytes = File.ReadAllBytes(lnkPath);
                if (bytes == null || bytes.Length == 0) return null;

                // 1. ANSI / Default string scan
                string s = Encoding.Default.GetString(bytes);
                string found = FindSoulseekInString(s);
                if (found != null) return found;

                // 2. Unicode string scan (even byte offset)
                string u0 = Encoding.Unicode.GetString(bytes);
                found = FindSoulseekInString(u0);
                if (found != null) return found;

                // 3. Unicode string scan (odd byte offset alignment)
                if (bytes.Length > 1)
                {
                    string u1 = Encoding.Unicode.GetString(bytes, 1, bytes.Length - 1);
                    found = FindSoulseekInString(u1);
                    if (found != null) return found;
                }
            }
            catch { }
            return null;
        }

        private void DetectSoulseekPath()
        {
            AppendLog("正在智能检索 SoulseekQt 安装位置...");

            // 1. Highest Priority: Inspect actively running process
            try
            {
                Process[] procs = Process.GetProcessesByName("SoulseekQt");
                if (procs != null && procs.Length > 0)
                {
                    try
                    {
                        string runningExe = procs[0].MainModule.FileName;
                        if (File.Exists(runningExe))
                        {
                            txtPath.Text = runningExe;
                            lblDetectSource.Text = "来源：正在运行的进程";
                            AppendLog("【智能定位】已从运行中的 SoulseekQt 进程精确定位: " + runningExe);
                            RefreshFileStatus();
                            return;
                        }
                    }
                    catch { }
                    finally
                    {
                        foreach (Process p in procs) { try { p.Dispose(); } catch { } }
                    }
                }
            }
            catch { }

            // 2. Priority 2: Patcher's own directory (Portable mode)
            string localExe = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "SoulseekQt.exe");
            if (File.Exists(localExe))
            {
                txtPath.Text = localExe;
                lblDetectSource.Text = "来源：补丁器同级目录 (便携模式)";
                AppendLog("【智能定位】已在补丁器所在目录找到主程序: " + localExe);
                RefreshFileStatus();
                return;
            }

            // 3. Priority 3: Desktop and Start Menu shortcuts (.lnk)
            string[] shortcutDirs = new string[]
            {
                Environment.GetFolderPath(Environment.SpecialFolder.Programs),
                Environment.GetFolderPath(Environment.SpecialFolder.CommonPrograms),
                Environment.GetFolderPath(Environment.SpecialFolder.Desktop),
                Environment.GetFolderPath(Environment.SpecialFolder.CommonDesktopDirectory)
            };

            foreach (string sDir in shortcutDirs)
            {
                if (Directory.Exists(sDir))
                {
                    try
                    {
                        string[] lnks = Directory.GetFiles(sDir, "*soulseek*.lnk", SearchOption.AllDirectories);
                        foreach (string lnk in lnks)
                        {
                            string target = ResolveLnkTarget(lnk);
                            if (!string.IsNullOrEmpty(target) && File.Exists(target))
                            {
                                string evalMsg; long sz; bool bak; PatchOffsets off;
                                PatchStatus st = PatcherEngine.EvaluateFile(target, out evalMsg, out sz, out bak, out off);
                                if (st == PatchStatus.OfficialEnglishReady || st == PatchStatus.AlreadyPatched)
                                {
                                    txtPath.Text = target;
                                    lblDetectSource.Text = "来源：桌面/开始菜单快捷方式";
                                    AppendLog("【智能定位】已从快捷方式解析到主程序: " + target);
                                    RefreshFileStatus();
                                    return;
                                }
                            }
                        }
                    }
                    catch { }
                }
            }

            // 4. Priority 4: Multi-Drive Scan (Checking all fixed & removable drives: C, D, E, F, etc.)
            List<string> candidateSubPaths = new List<string>
            {
                @"Program Files\SoulseekQt\SoulseekQt.exe",
                @"Program Files (x86)\SoulseekQt\SoulseekQt.exe",
                @"SoulseekQt\SoulseekQt.exe",
                @"Soulseek\SoulseekQt.exe",
                @"Software\SoulseekQt\SoulseekQt.exe",
                @"Apps\SoulseekQt\SoulseekQt.exe",
                @"PortableApps\SoulseekQt\SoulseekQt.exe",
                @"Tools\SoulseekQt\SoulseekQt.exe"
            };

            try
            {
                DriveInfo[] drives = DriveInfo.GetDrives();
                foreach (DriveInfo d in drives)
                {
                    try
                    {
                        if (d.DriveType != DriveType.Fixed && d.DriveType != DriveType.Removable) continue;
                        if (!d.IsReady) continue;

                        foreach (string sub in candidateSubPaths)
                        {
                            string candidate = Path.Combine(d.RootDirectory.FullName, sub);
                            if (File.Exists(candidate))
                            {
                                string evalMsg; long sz; bool bak; PatchOffsets off;
                                PatchStatus st = PatcherEngine.EvaluateFile(candidate, out evalMsg, out sz, out bak, out off);
                                if (st == PatchStatus.OfficialEnglishReady || st == PatchStatus.AlreadyPatched)
                                {
                                    txtPath.Text = candidate;
                                    lblDetectSource.Text = "来源：" + d.Name + " 盘目录搜索";
                                    AppendLog(string.Format("【智能定位】在 {0} 盘找到安装目录: {1}", d.Name, candidate));
                                    RefreshFileStatus();
                                    return;
                                }
                            }
                        }
                    }
                    catch { }
                }
            }
            catch { }

            // 5. Priority 5: User LocalAppData & AppData
            string[] userAppPaths = new string[]
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Programs\SoulseekQt\SoulseekQt.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), @"SoulseekQt\SoulseekQt.exe")
            };

            foreach (string p in userAppPaths)
            {
                if (File.Exists(p))
                {
                    string evalMsg; long sz; bool bak; PatchOffsets off;
                    PatchStatus st = PatcherEngine.EvaluateFile(p, out evalMsg, out sz, out bak, out off);
                    if (st == PatchStatus.OfficialEnglishReady || st == PatchStatus.AlreadyPatched)
                    {
                        txtPath.Text = p;
                        lblDetectSource.Text = "来源：用户应用数据目录";
                        AppendLog("【智能定位】在用户配置目录找到主程序: " + p);
                        RefreshFileStatus();
                        return;
                    }
                }
            }

            lblDetectSource.Text = "未自动检测到";
            AppendLog("未在常用目录自动找到 SoulseekQt，请点击【浏览...】手动指定 SoulseekQt.exe");
            RefreshFileStatus();
        }

        private void txtPath_TextChanged(object sender, EventArgs e)
        {
            RefreshFileStatus();
        }

        private void RefreshFileStatus()
        {
            if (isOperating)
            {
                btnPatch.Enabled = false;
                btnRestore.Enabled = false;
                return;
            }

            string path = PatcherEngine.NormalizeTargetExePath(txtPath.Text);
            string msg;
            long fSize;
            bool bakExists;
            PatchOffsets offsets;
            PatchStatus status = PatcherEngine.EvaluateFile(path, out msg, out fSize, out bakExists, out offsets);

            lblChineseStatusPill.Text = msg;
            if (status == PatchStatus.OfficialEnglishReady)
            {
                lblChineseStatusPill.ForeColor = Color.FromArgb(2, 132, 199); // Sky 600
                btnPatch.Text = "一键安装汉化";
                btnPatch.Enabled = true;
            }
            else if (status == PatchStatus.AlreadyPatched)
            {
                lblChineseStatusPill.ForeColor = Color.FromArgb(5, 150, 105); // Emerald 600
                btnPatch.Text = "重新打入汉化";
                btnPatch.Enabled = true;
            }
            else
            {
                lblChineseStatusPill.ForeColor = Color.FromArgb(220, 38, 38); // Red 600
                btnPatch.Text = "一键安装汉化";
                btnPatch.Enabled = false;
            }

            if (bakExists)
            {
                try
                {
                    FileInfo fi = new FileInfo(path + ".bak");
                    if (fi.Length >= PatcherEngine.MinValidExeSize)
                    {
                        lblBackupStatusPill.Text = string.Format("存在官方原版备份 ({0:N1} MB)", fi.Length / 1048576.0);
                        lblBackupStatusPill.ForeColor = Color.FromArgb(5, 150, 105); // Emerald 600
                        btnRestore.Enabled = true;
                    }
                    else
                    {
                        lblBackupStatusPill.Text = "备份文件异常或损坏 (体积过小)";
                        lblBackupStatusPill.ForeColor = Color.FromArgb(220, 38, 38); // Red 600
                        btnRestore.Enabled = false;
                    }
                }
                catch
                {
                    lblBackupStatusPill.Text = "无法读取备份文件";
                    lblBackupStatusPill.ForeColor = Color.FromArgb(220, 38, 38);
                    btnRestore.Enabled = false;
                }
            }
            else
            {
                lblBackupStatusPill.Text = "未创建备份 (汉化时自动创建)";
                lblBackupStatusPill.ForeColor = Color.FromArgb(217, 119, 6); // Amber 600
                btnRestore.Enabled = false;
            }

            lblChineseStatusPill.Left = lblChineseStatusKey.Right + 6;
            lblBackupStatusPill.Left = lblBackupStatusKey.Right + 6;
        }

        private void btnBrowse_Click(object sender, EventArgs e)
        {
            if (isOperating) return;
            using (OpenFileDialog ofd = new OpenFileDialog())
            {
                ofd.Title = "选择 SoulseekQt 主程序 (SoulseekQt.exe)";
                ofd.Filter = "SoulseekQt 可执行文件 (SoulseekQt.exe)|SoulseekQt.exe|可执行文件 (*.exe)|*.exe";
                if (ofd.ShowDialog() == DialogResult.OK)
                {
                    txtPath.Text = ofd.FileName;
                    lblDetectSource.Text = "来源：用户手动选择";
                    AppendLog("用户手动指定了主程序: " + ofd.FileName);
                }
            }
        }

        private bool EnsureProcessClosed()
        {
            Process[] procs = null;
            try
            {
                procs = Process.GetProcessesByName("SoulseekQt");
                if (procs != null && procs.Length > 0)
                {
                    DialogResult dr = MessageBox.Show(
                        "检测到 SoulseekQt 当前正在运行。\n\n打补丁或恢复文件前必须先退出 SoulseekQt。\n是否由本工具帮您自动关闭运行中的进程？",
                        "进程占用提醒",
                        MessageBoxButtons.YesNo,
                        MessageBoxIcon.Warning);

                    if (dr == DialogResult.Yes)
                    {
                        PatcherEngine.CloseRunningProcesses(msg => AppendLog(msg), true);
                        return true;
                    }
                    else
                    {
                        AppendLog("操作已取消：SoulseekQt 进程仍在运行。");
                        return false;
                    }
                }
            }
            finally
            {
                if (procs != null)
                {
                    foreach (Process p in procs) { try { p.Dispose(); } catch { } }
                }
            }
            return true;
        }

        private void SafeLaunchSoulseek(string exePath)
        {
            try
            {
                exePath = (exePath ?? "").Trim('"', ' ');
                if (!File.Exists(exePath))
                {
                    AppendLog("未找到 SoulseekQt.exe 文件，无法自动启动: " + exePath);
                    return;
                }
                AppendLog("正在安全启动汉化后的 SoulseekQt (降低为标准用户权限)...");
                bool isElevated = IsAdministrator();

                if (isElevated)
                {
                    // De-elevate through Windows Shell (explorer.exe) to protect against elevated P2P vulnerabilities
                    ProcessStartInfo psi = new ProcessStartInfo("explorer.exe", "\"" + exePath + "\"");
                    psi.WorkingDirectory = Path.GetDirectoryName(exePath);
                    using (Process p = Process.Start(psi)) { }
                }
                else
                {
                    ProcessStartInfo psi = new ProcessStartInfo(exePath);
                    psi.WorkingDirectory = Path.GetDirectoryName(exePath);
                    using (Process p = Process.Start(psi)) { }
                }
                AppendLog("SoulseekQt 启动成功！");
            }
            catch (Exception ex)
            {
                AppendLog("安全启动失败: " + ex.Message + "，尝试直接拉起...");
                try
                {
                    ProcessStartInfo psi = new ProcessStartInfo(exePath);
                    psi.WorkingDirectory = Path.GetDirectoryName(exePath);
                    using (Process p = Process.Start(psi)) { }
                    AppendLog("SoulseekQt 启动成功！");
                }
                catch (Exception ex2)
                {
                    AppendLog("自动启动失败: " + ex2.Message);
                }
            }
        }

        private void btnPatch_Click(object sender, EventArgs e)
        {
            if (isOperating) return;
            isOperating = true;
            btnPatch.Enabled = false;
            btnRestore.Enabled = false;
            btnBrowse.Enabled = false;
            txtPath.ReadOnly = true;
            try
            {
                string exePath = PatcherEngine.NormalizeTargetExePath(txtPath.Text);
                if (!File.Exists(exePath))
                {
                    MessageBox.Show("未找到 SoulseekQt.exe 文件，请核对路径！", "错误", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    return;
                }

                if (!TryElevateIfNeeded(exePath, AutoAction.Patch)) return;
                if (!EnsureProcessClosed()) return;

                AppendLog("----------------------------------------");
                AppendLog("开始执行一键汉化操作...");

                string error;
                bool ok = PatcherEngine.ExecutePatch(exePath, true, msg => AppendLog(msg), out error);

                if (ok)
                {
                    MessageBox.Show(
                        "SoulseekQt 简体中文汉化补丁安装成功！\n\n已自动创建 SoulseekQt.exe.bak 官方备份，随时可一键无损还原。\n祝您听歌愉快！",
                        "汉化成功",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Information);

                    if (chkAutoLaunch.Checked)
                    {
                        SafeLaunchSoulseek(exePath);
                    }
                }
                else
                {
                    AppendLog("【汉化失败】" + error);
                    MessageBox.Show("汉化失败：" + error, "错误", MessageBoxButtons.OK, MessageBoxIcon.Error);
                }
            }
            finally
            {
                isOperating = false;
                btnBrowse.Enabled = true;
                txtPath.ReadOnly = false;
                RefreshFileStatus();
            }
        }

        private void btnRestore_Click(object sender, EventArgs e)
        {
            if (isOperating) return;
            isOperating = true;
            btnPatch.Enabled = false;
            btnRestore.Enabled = false;
            btnBrowse.Enabled = false;
            txtPath.ReadOnly = true;
            try
            {
                string exePath = PatcherEngine.NormalizeTargetExePath(txtPath.Text);
                string bakPath = exePath + ".bak";

                if (!File.Exists(bakPath))
                {
                    MessageBox.Show("未找到原版备份文件 (SoulseekQt.exe.bak)，无法执行自动还原。", "提示", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return;
                }

                if (!TryElevateIfNeeded(exePath, AutoAction.Restore)) return;
                if (!EnsureProcessClosed()) return;

                AppendLog("----------------------------------------");
                AppendLog("开始执行一键恢复官方原版操作...");

                string error;
                bool ok = PatcherEngine.ExecuteRestore(exePath, msg => AppendLog(msg), out error);

                if (ok)
                {
                    MessageBox.Show(
                        "已成功将 SoulseekQt 恢复为官方原版！",
                        "恢复成功",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Information);
                }
                else
                {
                    AppendLog("【恢复失败】" + error);
                    MessageBox.Show("恢复失败：" + error, "错误", MessageBoxButtons.OK, MessageBoxIcon.Error);
                }
            }
            finally
            {
                isOperating = false;
                btnBrowse.Enabled = true;
                txtPath.ReadOnly = false;
                RefreshFileStatus();
            }
        }
    }

    public static class Program
    {
        [DllImport("kernel32.dll")]
        private static extern bool AttachConsole(int dwProcessId);
        private const int ATTACH_PARENT_PROCESS = -1;

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool SetProcessDpiAwarenessContext(IntPtr dpiContext);

        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        private static void InitConsole()
        {
            AttachConsole(ATTACH_PARENT_PROCESS);
            try
            {
                Encoding utf8NoBom = new UTF8Encoding(false);
                var stdOut = new StreamWriter(Console.OpenStandardOutput(), utf8NoBom) { AutoFlush = true };
                Console.SetOut(stdOut);
                var stdErr = new StreamWriter(Console.OpenStandardError(), utf8NoBom) { AutoFlush = true };
                Console.SetError(stdErr);
            }
            catch { }
        }

        [STAThread]
        public static int Main(string[] args)
        {
            // Enable Per-Monitor V2 DPI Awareness for high resolution rendering
            try
            {
                SetProcessDpiAwarenessContext((IntPtr)(-4));
            }
            catch
            {
                try { SetProcessDPIAware(); } catch { }
            }

            string mode = null;
            string targetPath = null;
            bool isSilent = false;
            bool autoLaunch = true;

            if (args != null && args.Length > 0)
            {
                for (int i = 0; i < args.Length; i++)
                {
                    string a = args[i].Trim();
                    if (string.Equals(a, "--silent", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(a, "-s", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(a, "/s", StringComparison.OrdinalIgnoreCase))
                    {
                        isSilent = true;
                    }
                    else if (string.Equals(a, "--no-launch", StringComparison.OrdinalIgnoreCase) ||
                             string.Equals(a, "-nl", StringComparison.OrdinalIgnoreCase) ||
                             string.Equals(a, "/no-launch", StringComparison.OrdinalIgnoreCase))
                    {
                        autoLaunch = false;
                    }
                    else if (string.Equals(a, "--patch", StringComparison.OrdinalIgnoreCase) ||
                             string.Equals(a, "/patch", StringComparison.OrdinalIgnoreCase))
                    {
                        mode = "patch";
                    }
                    else if (string.Equals(a, "--restore", StringComparison.OrdinalIgnoreCase) ||
                             string.Equals(a, "/restore", StringComparison.OrdinalIgnoreCase))
                    {
                        mode = "restore";
                    }
                    else if (string.Equals(a, "--status", StringComparison.OrdinalIgnoreCase) ||
                             string.Equals(a, "/status", StringComparison.OrdinalIgnoreCase))
                    {
                        mode = "status";
                    }
                    else if (string.Equals(a, "--auto-patch", StringComparison.OrdinalIgnoreCase))
                    {
                        mode = "auto-patch";
                    }
                    else if (string.Equals(a, "--auto-restore", StringComparison.OrdinalIgnoreCase))
                    {
                        mode = "auto-restore";
                    }
                    else if (!a.StartsWith("-") && !a.StartsWith("/"))
                    {
                        targetPath = a.Trim('"', ' ');
                    }
                }
            }

            if (!string.IsNullOrEmpty(targetPath))
            {
                targetPath = PatcherEngine.NormalizeTargetExePath(targetPath);
            }

            // Headless / CLI execution
            bool isCli = isSilent || mode == "status" || mode == "patch" || mode == "restore";
            if (isCli)
            {
                InitConsole();

                if (string.IsNullOrEmpty(targetPath))
                {
                    targetPath = PatcherEngine.FindDefaultSoulseekPath();
                    if (string.IsNullOrEmpty(targetPath))
                    {
                        targetPath = @"C:\Program Files\SoulseekQt\SoulseekQt.exe";
                    }
                }
                else
                {
                    targetPath = PatcherEngine.NormalizeTargetExePath(targetPath);
                }

                if (mode == "status")
                {
                    string msg;
                    long sz;
                    bool bak;
                    PatchOffsets off;
                    PatchStatus st = PatcherEngine.EvaluateFile(targetPath, out msg, out sz, out bak, out off);
                    Console.WriteLine(string.Format("STATUS: {0} | {1} | Size: {2} | Backup: {3} | Offsets: {4}", st, msg, sz, bak, off.DiagnosticSummary));
                    return 0;
                }

                if (mode == "restore" || mode == "auto-restore")
                {
                    Console.WriteLine("[CLI] Restoring original official SoulseekQt from backup: " + targetPath);
                    PatcherEngine.CloseRunningProcesses(m => Console.WriteLine("[CLI] " + m), true);
                    string err;
                    bool ok = PatcherEngine.ExecuteRestore(targetPath, m => Console.WriteLine("[CLI] " + m), out err);
                    if (ok)
                    {
                        Console.WriteLine("[CLI] SUCCESS: SoulseekQt restored to original.");
                        return 0;
                    }
                    else
                    {
                        Console.Error.WriteLine("[CLI] ERROR: " + err);
                        return 1;
                    }
                }

                // Default CLI action is patch
                Console.WriteLine("[CLI] Patching SoulseekQt to Simplified Chinese: " + targetPath);
                PatcherEngine.CloseRunningProcesses(m => Console.WriteLine("[CLI] " + m), true);
                string patchErr;
                bool patchOk = PatcherEngine.ExecutePatch(targetPath, true, m => Console.WriteLine("[CLI] " + m), out patchErr);
                if (patchOk)
                {
                    Console.WriteLine("[CLI] SUCCESS: SoulseekQt Chinese patch applied successfully.");
                    return 0;
                }
                else
                {
                    Console.Error.WriteLine("[CLI] ERROR: " + patchErr);
                    return 1;
                }
            }

            // GUI launch
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            AutoAction autoAction = AutoAction.None;
            if (mode == "auto-patch") autoAction = AutoAction.Patch;
            else if (mode == "auto-restore") autoAction = AutoAction.Restore;

            Application.Run(new PatcherForm(targetPath, autoAction, autoLaunch));
            return 0;
        }
    }
}
